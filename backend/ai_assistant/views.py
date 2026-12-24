import json
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from transactions.models import Category, Transaction
from transactions.serializers import TransactionSerializer
from .analytics_service import (
    build_fallback_analysis_tips,
    build_financial_context,
    compute_statistical_budget_recommendations,
)
from .gemini_service import (
    GeminiAPIError,
    GeminiNotConfiguredError,
    extract_receipt_data,
    generate_text,
    is_gemini_configured,
)
from .models import ChatMessage, ReceiptScan
from .serializers import ChatMessageSerializer, ReceiptScanSerializer


class AIStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"gemini_configured": is_gemini_configured()})


class ChatHistoryView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        messages = ChatMessage.objects.filter(user=request.user).order_by("created_at")
        return Response(
            {
                "gemini_configured": is_gemini_configured(),
                "messages": ChatMessageSerializer(messages, many=True).data,
            }
        )

    def delete(self, request):
        ChatMessage.objects.filter(user=request.user).delete()
        return Response({"detail": "Conversation cleared."})


class ChatAskView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        question = (request.data.get("message") or "").strip()
        if not question:
            return Response(
                {"detail": "Please enter a question."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_msg = ChatMessage.objects.create(
            user=request.user, role="user", content=question, used_ai=False
        )

        ctx = build_financial_context(request.user)
        recent_history = list(
            ChatMessage.objects.filter(user=request.user)
            .exclude(pk=user_msg.pk)
            .order_by("-created_at")[:8]
        )
        recent_history.reverse()

        conversation_snippet = "\n".join(
            f"{'User' if m.role == 'user' else 'Assistant'}: {m.content}"
            for m in recent_history
        )

        system_instruction = (
            "You are SmartSpend AI, a sharp, empathetic, and practical personal finance assistant. "
            "ALWAYS base every number, category, comparison, and recommendation STRICTLY on the user's "
            "actual financial records provided in JSON below. Never invent transactions or balances. "
            f"Use the user's preferred currency ({ctx['currency']}) consistently. "
            "Format responses cleanly with short headings, bullet points, and bold numbers for readability. "
            "If the user has little or no transaction data, politely mention that and explain what they can add."
        )

        prompt = f"""
USER FINANCIAL SNAPSHOT (live database records as of {ctx['today']}):
{json.dumps(ctx, indent=2)}

RECENT CONVERSATION:
{conversation_snippet or "(none)"}

CURRENT USER QUESTION:
{question}
""".strip()

        try:
            reply_text = generate_text(
                prompt=prompt, system_instruction=system_instruction, temperature=0.35
            )
            assistant_msg = ChatMessage.objects.create(
                user=request.user, role="assistant", content=reply_text, used_ai=True
            )
            return Response(
                {
                    "user_message": ChatMessageSerializer(user_msg).data,
                    "assistant_message": ChatMessageSerializer(assistant_msg).data,
                    "gemini_configured": True,
                }
            )
        except GeminiNotConfiguredError as exc:
            return Response(
                {
                    "detail": str(exc),
                    "code": "GEMINI_NOT_CONFIGURED",
                    "user_message": ChatMessageSerializer(user_msg).data,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except GeminiAPIError as exc:
            return Response(
                {
                    "detail": str(exc),
                    "code": "GEMINI_API_ERROR",
                    "user_message": ChatMessageSerializer(user_msg).data,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )


class SpendingAnalysisView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today = date.today()
        month = int(request.query_params.get("month", today.month))
        year = int(request.query_params.get("year", today.year))
        include_ai = request.query_params.get("include_ai", "true").lower() == "true"

        ctx = build_financial_context(request.user, month=month, year=year)
        tips = build_fallback_analysis_tips(ctx)
        ai_summary = None
        ai_error = None
        gemini_ready = is_gemini_configured()

        if include_ai and gemini_ready and ctx["total_transaction_count"] > 0:
            system_instruction = (
                "You are SmartSpend AI, a personal finance analyst. "
                "Generate a concise, high-value monthly financial review using ONLY the provided real data. "
                "Include: (1) Executive Summary (2-3 sentences), (2) Top Cost Drivers, "
                "(3) Unusual Spending Callouts (if any), and (4) 3 Specific Actions to Save Money. "
                f"Use currency {ctx['currency']} and format cleanly with markdown."
            )
            prompt = f"Analyze this financial data:\n{json.dumps(ctx, indent=2)}"
            try:
                ai_summary = generate_text(prompt, system_instruction, temperature=0.35)
            except (GeminiNotConfiguredError, GeminiAPIError) as exc:
                ai_error = str(exc)

        high_expense_categories = [
            c for c in ctx["category_breakdown"] if c["share_pct"] >= 15
        ] or ctx["category_breakdown"][:3]

        return Response(
            {
                "period": ctx["period_label"],
                "currency": ctx["currency"],
                "gemini_configured": gemini_ready,
                "current_month": ctx["current_month"],
                "previous_month": ctx["previous_month"],
                "high_expense_categories": high_expense_categories,
                "anomalies": ctx["anomalies"],
                "suggestions": tips,
                "ai_summary": ai_summary,
                "ai_error": ai_error,
                "category_breakdown": ctx["category_breakdown"],
                "transaction_count": ctx["total_transaction_count"],
            }
        )


class BudgetRecommendationsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        today = date.today()
        month = int(request.query_params.get("month", today.month))
        year = int(request.query_params.get("year", today.year))

        data = compute_statistical_budget_recommendations(request.user, month, year)
        data["gemini_configured"] = is_gemini_configured()
        data["ai_note"] = None

        if is_gemini_configured() and data["recommendations"]:
            try:
                prompt = (
                    "Give a concise 2-3 sentence strategic budgeting tip based strictly on these "
                    f"monthly budget recommendations (currency {data['currency']}):\n"
                    f"{json.dumps(data, indent=2)}"
                )
                data["ai_note"] = generate_text(
                    prompt,
                    system_instruction="You are a concise, practical personal finance coach.",
                    temperature=0.3,
                )
            except (GeminiNotConfiguredError, GeminiAPIError):
                data["ai_note"] = None

        return Response(data)


class ReceiptScanListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        scans = ReceiptScan.objects.filter(user=request.user).select_related("suggested_category")[:20]
        return Response(
            {
                "gemini_configured": is_gemini_configured(),
                "scans": ReceiptScanSerializer(scans, many=True, context={"request": request}).data,
            }
        )

    def post(self, request):
        uploaded = request.FILES.get("image")
        if not uploaded:
            return Response(
                {"detail": "Please upload a receipt image file."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not uploaded.content_type or not uploaded.content_type.startswith("image/"):
            return Response(
                {"detail": "Only image files (JPG, PNG, WEBP) are supported."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded.size > 10 * 1024 * 1024:
            return Response(
                {"detail": "Receipt image must be smaller than 10 MB."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        scan = ReceiptScan.objects.create(user=request.user, image=uploaded, status="pending")

        expense_categories = list(
            Category.objects.filter(user=request.user, type="expense")
        )
        cat_names = [c.name for c in expense_categories]

        try:
            extracted = extract_receipt_data(scan.image.path, cat_names)
        except GeminiNotConfiguredError as exc:
            scan.status = "failed"
            scan.raw_notes = str(exc)
            scan.save()
            return Response(
                {
                    "detail": str(exc),
                    "code": "GEMINI_NOT_CONFIGURED",
                    "scan": ReceiptScanSerializer(scan, context={"request": request}).data,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except GeminiAPIError as exc:
            scan.status = "failed"
            scan.raw_notes = str(exc)
            scan.save()
            return Response(
                {
                    "detail": str(exc),
                    "code": "GEMINI_API_ERROR",
                    "scan": ReceiptScanSerializer(scan, context={"request": request}).data,
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        # Populate extracted fields safely
        scan.merchant_name = str(extracted.get("merchant_name") or "").strip()[:160]
        raw_date = extracted.get("purchase_date")
        if raw_date:
            try:
                scan.purchase_date = datetime.strptime(str(raw_date).strip(), "%Y-%m-%d").date()
            except ValueError:
                scan.purchase_date = date.today()
        else:
            scan.purchase_date = date.today()

        raw_total = extracted.get("total_amount")
        if raw_total is not None and raw_total != "":
            try:
                scan.total_amount = Decimal(str(raw_total)).quantize(Decimal("0.01"))
            except (InvalidOperation, ValueError):
                scan.total_amount = None

        scan.currency = str(extracted.get("currency") or request.user.preferred_currency)[:10]
        suggested_name = str(extracted.get("suggested_category") or "").strip()
        scan.suggested_category_name = suggested_name[:80]

        matched_cat = next(
            (c for c in expense_categories if c.name.lower() == suggested_name.lower()),
            None,
        )
        if not matched_cat and suggested_name:
            matched_cat = next(
                (c for c in expense_categories if suggested_name.lower() in c.name.lower()),
                None,
            )
        scan.suggested_category = matched_cat

        items = extracted.get("items")
        scan.items = items if isinstance(items, list) else []
        scan.raw_notes = str(extracted.get("notes") or "")
        scan.status = "pending"
        scan.save()

        return Response(
            ReceiptScanSerializer(scan, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class ReceiptScanConfirmView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        try:
            scan = ReceiptScan.objects.get(pk=pk, user=request.user)
        except ReceiptScan.DoesNotExist:
            return Response({"detail": "Receipt scan not found."}, status=status.HTTP_404_NOT_FOUND)

        if scan.status == "saved" and scan.transaction_id:
            return Response(
                {"detail": "This receipt has already been saved as a transaction."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        title = (request.data.get("merchant_name") or scan.merchant_name or "").strip()
        if not title:
            return Response({"detail": "Merchant name is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            amount = Decimal(str(request.data.get("total_amount", scan.total_amount)))
            if amount <= 0:
                raise ValueError()
        except (InvalidOperation, ValueError, TypeError):
            return Response(
                {"detail": "A valid positive total amount is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_date = request.data.get("purchase_date") or (
            scan.purchase_date.isoformat() if scan.purchase_date else date.today().isoformat()
        )
        try:
            tx_date = datetime.strptime(str(raw_date).strip(), "%Y-%m-%d").date()
        except ValueError:
            return Response({"detail": "Purchase date must be YYYY-MM-DD."}, status=status.HTTP_400_BAD_REQUEST)

        category = None
        cat_id = request.data.get("category")
        if cat_id:
            category = Category.objects.filter(pk=cat_id, user=request.user, type="expense").first()
        if not category:
            category = scan.suggested_category

        items = request.data.get("items", scan.items)
        description_parts = []
        notes = (request.data.get("description") or "").strip()
        if notes:
            description_parts.append(notes)
        if isinstance(items, list) and items:
            item_lines = [
                f"- {it.get('name', 'Item')} x{it.get('quantity', 1)}: {it.get('price', '')}"
                for it in items
                if isinstance(it, dict)
            ]
            if item_lines:
                description_parts.append("Receipt Items:\n" + "\n".join(item_lines))

        payment_method = request.data.get("payment_method", "card")
        if payment_method not in ("card", "bank", "cash", "upi", "other"):
            payment_method = "card"

        tx = Transaction.objects.create(
            user=request.user,
            category=category,
            type="expense",
            amount=amount.quantize(Decimal("0.01")),
            title=title[:160],
            description="\n\n".join(description_parts),
            date=tx_date,
            payment_method=payment_method,
            source="receipt",
            receipt_image=scan.image,
        )

        scan.merchant_name = title[:160]
        scan.purchase_date = tx_date
        scan.total_amount = amount.quantize(Decimal("0.01"))
        scan.suggested_category = category
        scan.items = items if isinstance(items, list) else []
        scan.transaction = tx
        scan.status = "saved"
        scan.save()

        return Response(
            {
                "transaction": TransactionSerializer(tx).data,
                "scan": ReceiptScanSerializer(scan, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request, pk):
        deleted, _ = ReceiptScan.objects.filter(pk=pk, user=request.user).delete()
        if not deleted:
            return Response({"detail": "Receipt scan not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)

