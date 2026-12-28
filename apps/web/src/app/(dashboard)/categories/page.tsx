'use client';

import { useCategories } from '@/lib/hooks/use-categories';
import { CategoryForm } from './_components/category-form';
import { CategoryList } from './_components/category-list';

export default function CategoriesPage() {
  const { data: categories, isLoading, isError } = useCategories();

  return (
    <div className="p-4 sm:p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Categories
      </h1>
      <p className="mt-2 text-muted-foreground">
        Manage your spending categories and their budget limits.
      </p>

      <div className="mt-6">
        <CategoryForm />
      </div>

      {isLoading && (
        <p className="mt-8 text-sm text-muted-foreground">Loading categories…</p>
      )}
      {isError && (
        <p role="alert" className="mt-8 text-sm text-negative">
          Could not load categories. Please try again.
        </p>
      )}
      {categories && <CategoryList categories={categories} />}
    </div>
  );
}
