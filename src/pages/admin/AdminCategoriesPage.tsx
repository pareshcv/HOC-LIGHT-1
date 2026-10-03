import React, { useState } from 'react';
import { useCatalogue } from '../../context/CatalogueContext';
import { ProductCategory } from '../../types';
import { Layers, Plus, Edit3, Trash2, CheckCircle2, Save, X } from 'lucide-react';

export const AdminCategoriesPage: React.FC = () => {
  const { categories, products, addCategory, updateCategory, deleteCategory } = useCatalogue();
  const [editingCategory, setEditingCategory] = useState<ProductCategory | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);

  const triggerToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleStartCreate = () => {
    setEditingCategory(null);
    setIsNew(true);
    setName('');
    setSlug('');
    setDescription('');
    setDisplayOrder(categories.length + 1);
  };

  const handleStartEdit = (cat: ProductCategory) => {
    setEditingCategory(cat);
    setIsNew(false);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description || '');
    setDisplayOrder(cat.displayOrder || 1);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    const catSlug = slug.trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, {
          name: name.trim(),
          slug: catSlug,
          description: description.trim(),
          displayOrder: Number(displayOrder) || 1
        });
        triggerToast(`Updated category "${name}"`);
      } else {
        await addCategory({
          name: name.trim(),
          slug: catSlug,
          description: description.trim(),
          displayOrder: Number(displayOrder) || (categories.length + 1)
        });
        triggerToast(`Created category "${name}"`);
      }

      setEditingCategory(null);
      setIsNew(false);
    } catch (err) {
      triggerToast('Error saving category');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, catName: string) => {
    const attachedCount = products.filter(p => p.categoryId === id).length;
    if (attachedCount > 0) {
      alert(`Cannot delete category "${catName}" because it currently has ${attachedCount} products attached. Reassign or delete those products first.`);
      return;
    }

    if (window.confirm(`Are you sure you want to delete category "${catName}"?`)) {
      try {
        await deleteCategory(id);
        triggerToast(`Deleted category "${catName}"`);
      } catch (err) {
        triggerToast('Error deleting category');
      }
    }
  };

  return (
    <div className="space-y-6" id="admin-categories-page">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-slate-950 text-white px-4 py-2.5 rounded-xl shadow-xl border border-amber-500/50 flex items-center gap-2 text-xs font-bold animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-6 h-6 text-amber-500" />
            <span>Lighting Categories Manager</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Organize architectural catalogue models into intuitive categories. All categories are fully editable.
          </p>
        </div>

        <button
          onClick={handleStartCreate}
          className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs flex items-center gap-2 cursor-pointer transition-all active:scale-95"
          id="admin-add-category-btn"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Category</span>
        </button>
      </div>

      {/* Category List - Horizontally scrollable internally on mobile */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Mobile Swipe Notice Bar */}
        <div className="sm:hidden px-4 py-2 bg-gradient-to-r from-amber-50 to-amber-100/60 border-b border-amber-200/60 flex items-center justify-between text-[11px] text-amber-900 font-semibold">
          <span>👈 Scroll left/right inside to view all details & edit 👉</span>
          <span className="font-bold text-[10px] bg-amber-300/80 px-2 py-0.5 rounded-full text-slate-950">
            {categories.length} Total
          </span>
        </div>

        {/* Scrollable table container */}
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-900 text-white font-bold text-[11px] uppercase tracking-wider">
                <th className="py-3.5 px-4 w-16 text-center">Order</th>
                <th className="py-3.5 px-4 min-w-[180px]">Category Name</th>
                <th className="py-3.5 px-4 min-w-[140px]">Slug</th>
                <th className="py-3.5 px-4 min-w-[200px]">Description</th>
                <th className="py-3.5 px-4 w-28">Products</th>
                <th className="py-3.5 px-4 w-32 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => {
                const productCount = products.filter(p => p.categoryId === cat.id).length;
                return (
                  <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-500 font-bold text-center">
                      #{cat.displayOrder || 1}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                        <span className="text-slate-900 font-bold">{cat.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                      {cat.slug}
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-[11px] max-w-xs">
                      {cat.description ? (
                        <span className="line-clamp-2">{cat.description}</span>
                      ) : (
                        <span className="text-slate-400 italic">No description</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 font-bold text-[11px] border border-amber-200/50">
                        {productCount} Models
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleStartEdit(cat)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold flex items-center gap-1 transition-colors border border-amber-200 cursor-pointer"
                          title="Edit Category"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handleDelete(cat.id, cat.name)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 transition-colors cursor-pointer"
                          title="Delete Category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Create Modal */}
      {(editingCategory || isNew) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="font-bold text-sm text-white">
                {editingCategory ? `Edit Category: ${editingCategory.name}` : 'New Category'}
              </h3>
              <button
                onClick={() => { setEditingCategory(null); setIsNew(false); }}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Architectural Track Lights"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  URL Slug
                </label>
                <input
                  type="text"
                  placeholder="e.g. architectural-track-lights"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Brief description of this lighting group..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setEditingCategory(null); setIsNew(false); }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : 'Save Category'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
