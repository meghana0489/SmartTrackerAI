import calendar
import random
from datetime import date
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from budgets.models import Budget
from transactions.models import Category, Transaction
from transactions.signals import ensure_default_categories

User = get_user_model()


class Command(BaseCommand):
    help = "Optionally seed realistic multi-month sample transactions and budgets for a user."

    def add_arguments(self, parser):
        parser.add_argument("--email", type=str, required=True, help="Email of user to seed data for")
        parser.add_argument("--password", type=str, default="Demo@12345", help="Password if creating user")
        parser.add_argument("--months", type=int, default=6, help="Number of past months to seed")
        parser.add_argument("--reset", action="store_true", help="Clear existing transactions/budgets for this user first")

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        user, created = User.objects.get_or_create(
            email=email,
            defaults={
                "full_name": "Demo User",
                "preferred_currency": "USD",
                "monthly_savings_goal": Decimal("1200.00"),
            },
        )
        if created:
            user.set_password(options["password"])
            user.save()
            self.stdout.write(self.style.SUCCESS(f"Created user: {email}"))

        ensure_default_categories(user)

        if options["reset"]:
            Transaction.objects.filter(user=user).delete()
            Budget.objects.filter(user=user).delete()
            self.stdout.write("Cleared existing transactions and budgets.")

        cat_map = {
            (c.name, c.type): c for c in Category.objects.filter(user=user)
        }

        today = date.today()
        months_count = max(1, min(options["months"], 12))
        rng = random.Random(42)

        def add_months(y, m, delta):
            total = y * 12 + (m - 1) + delta
            return total // 12, (total % 12) + 1

        tx_to_create = []
        for i in range(months_count - 1, -1, -1):
            y, m = add_months(today.year, today.month, -i)
            max_day = today.day if (y == today.year and m == today.month) else calendar.monthrange(y, m)[1]

            # Monthly Salary
            tx_to_create.append(Transaction(
                user=user, category=cat_map.get(("Salary", "income")),
                type="income", amount=Decimal("5400.00"),
                title="Monthly Salary Deposit", date=date(y, m, 1),
                payment_method="bank", is_recurring=True,
                description="Primary employer payroll",
            ))

            # Occasional freelance income
            if rng.random() > 0.35 and max_day >= 12:
                tx_to_create.append(Transaction(
                    user=user, category=cat_map.get(("Freelance", "income")),
                    type="income", amount=Decimal(str(round(rng.uniform(450, 1250), 2))),
                    title="UI Consulting Project", date=date(y, m, min(14, max_day)),
                    payment_method="bank", description="Side consulting milestone",
                ))

            # Fixed Housing & Utilities
            tx_to_create.append(Transaction(
                user=user, category=cat_map.get(("Housing & Rent", "expense")),
                type="expense", amount=Decimal("1650.00"),
                title="Apartment Rent", date=date(y, m, min(2, max_day)),
                payment_method="bank", is_recurring=True,
            ))
            if max_day >= 5:
                tx_to_create.append(Transaction(
                    user=user, category=cat_map.get(("Utilities & Bills", "expense")),
                    type="expense", amount=Decimal(str(round(rng.uniform(145, 220), 2))),
                    title="Electric & Fiber Internet", date=date(y, m, 5),
                    payment_method="bank", is_recurring=True,
                ))
            if max_day >= 7:
                tx_to_create.append(Transaction(
                    user=user, category=cat_map.get(("Subscriptions", "expense")),
                    type="expense", amount=Decimal("64.99"),
                    title="Cloud & Streaming Bundle", date=date(y, m, 7),
                    payment_method="card", is_recurring=True,
                ))

            # Variable expenses
            variable_specs = [
                ("Groceries", ["Whole Foods Market", "Trader Joe's", "Fresh Mart"], 4, 55, 165),
                ("Food & Dining", ["Blue Bottle Coffee", "Sakura Sushi", "Urban Bistro", "Chipotle"], 5, 18, 95),
                ("Transportation", ["Uber Ride", "Shell Fuel Station", "City Metro Pass"], 3, 18, 75),
                ("Shopping", ["Amazon Order", "Uniqlo", "Best Buy Accessories"], 2, 45, 240),
                ("Entertainment", ["AMC Cinema", "Spotify Live", "Steam Store"], 2, 20, 85),
                ("Health & Medical", ["CVS Pharmacy", "Wellness Gym"], 1, 45, 95),
            ]
            for cat_name, merchants, count, lo, hi in variable_specs:
                cat = cat_map.get((cat_name, "expense"))
                # Add a noticeable dining spike in the current month for anomaly demo
                actual_count = count + (2 if (i == 0 and cat_name == "Food & Dining") else 0)
                for _ in range(actual_count):
                    day = rng.randint(1, max_day)
                    mult = 1.65 if (i == 0 and cat_name == "Food & Dining") else 1.0
                    amt = round(rng.uniform(lo, hi) * mult, 2)
                    tx_to_create.append(Transaction(
                        user=user, category=cat, type="expense",
                        amount=Decimal(str(amt)),
                        title=rng.choice(merchants),
                        date=date(y, m, day),
                        payment_method=rng.choice(["card", "upi", "cash"]),
                    ))

        Transaction.objects.bulk_create(tx_to_create)

        # Create current month budgets
        budget_targets = [
            (None, "4200.00", "Overall monthly spending cap"),
            ("Housing & Rent", "1700.00", "Fixed rent allocation"),
            ("Groceries", "550.00", "Weekly grocery target"),
            ("Food & Dining", "320.00", "Restaurants & coffee limit"),
            ("Shopping", "350.00", "Discretionary retail budget"),
            ("Transportation", "250.00", "Transit, fuel, and rides"),
            ("Utilities & Bills", "240.00", "Electricity and internet"),
            ("Entertainment", "180.00", "Movies, games, and events"),
        ]
        for cat_name, amt, note in budget_targets:
            cat = cat_map.get((cat_name, "expense")) if cat_name else None
            Budget.objects.update_or_create(
                user=user,
                category=cat,
                month=today.month,
                year=today.year,
                defaults={"amount": Decimal(amt), "alert_threshold_pct": 80, "notes": note},
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(tx_to_create)} transactions across {months_count} months and budgets for {email}."
            )
        )

