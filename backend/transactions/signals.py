from django.db.models.signals import post_save
from django.dispatch import receiver
from django.contrib.auth import get_user_model
from .models import Category, DEFAULT_CATEGORIES

User = get_user_model()


def ensure_default_categories(user):
    existing = set(
        Category.objects.filter(user=user).values_list("name", "type")
    )
    to_create = [
        Category(
            user=user,
            name=name,
            type=cat_type,
            icon=icon,
            color=color,
            is_default=True,
        )
        for name, cat_type, icon, color in DEFAULT_CATEGORIES
        if (name, cat_type) not in existing
    ]
    if to_create:
        Category.objects.bulk_create(to_create, ignore_conflicts=True)


@receiver(post_save, sender=User)
def create_default_categories_for_user(sender, instance, created, **kwargs):
    if created:
        ensure_default_categories(instance)

