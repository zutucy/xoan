/*
 * Copyright © 2026. All rights reserved.
 * Private and proprietary project. Unauthorized copying, distribution,
 * reproduction, or public redistribution is prohibited.
 */

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { AdminShell } from '../../components/layout/AdminShell';
import { Button, ErrorBanner, Input, Modal, Textarea } from '../../components/ui/Primitives';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  appendAuditLog,
  createClientId,
  deleteVideoPost,
  listAllVideosAdmin,
  listAuditLogsAdmin,
  listCategories,
  listReportsAdmin,
  resolveReportAdmin,
  updateVideoPost,
  upsertCategoryAdmin,
} from '../../lib/firebase/dbService';
import { formatProviderName, formatShortDateTime } from '../../lib/formatters';
import type { AuditLogRecord, CategoryRecord, ReportRecord, VideoPost } from '../../types/xoan';

export function AdminVideosPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      setVideos(await listAllVideosAdmin());
    } catch {
      setError('Could not load videos.');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = videos.filter((v) =>
    v.title.toLowerCase().includes(search.trim().toLowerCase())
  );

  const toggleVisibility = async (v: VideoPost) => {
    if (!firebaseUser) return;
    const nextVis = v.visibility === 'removed' ? 'members' : 'removed';
    await updateVideoPost(v.id, {
      visibility: nextVis,
      publicationStatus: nextVis === 'removed' ? 'removed' : 'published',
    });
    await appendAuditLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action: nextVis === 'removed' ? 'video_removed' : 'video_restored',
      targetType: 'video',
      targetId: v.id,
      result: 'success',
      summary: v.title,
    });
    await load();
    showToast(`Video ${nextVis === 'removed' ? 'hidden from members' : 'restored'}.`, 'info');
  };

  const handleHardDelete = async (v: VideoPost) => {
    if (!firebaseUser) return;
    await deleteVideoPost(v.id);
    await appendAuditLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action: 'video_deleted',
      targetType: 'video',
      targetId: v.id,
      result: 'success',
      summary: v.title,
    });
    await load();
    showToast('Video permanently deleted.', 'success');
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Videos</h1>
            <p className="text-sm text-[#A0A7B1]">Moderate shared videos, inspect processing states, and manage visibility.</p>
          </div>
          <div className="w-full sm:w-64">
            <Input
              aria-label="Search admin videos"
              placeholder="Filter by title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void load()} />}

        <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#2B323C] text-xs text-[#A0A7B1]">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Visibility</th>
                <th className="px-4 py-3 font-medium">Views</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B323C]">
              {filtered.map((v) => (
                <tr key={v.id} className="hover:bg-[#1D232B]/50">
                  <td className="px-4 py-3 font-medium text-[#F5F5F2] max-w-xs truncate">{v.title}</td>
                  <td className="px-4 py-3 text-xs text-[#A0A7B1]">{formatProviderName(v.provider)}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className={v.visibility === 'removed' ? 'text-[#E16A6A]' : 'text-[#55B88A]'}>
                      {v.visibility}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#A0A7B1]">
                    {v.qualifiedViewsCount || 0}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void toggleVisibility(v)}>
                        {v.visibility === 'removed' ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{v.visibility === 'removed' ? 'Restore' : 'Hide'}</span>
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void handleHardDelete(v)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}

export function AdminCategoriesPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRecord | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [subs, setSubs] = useState('');
  const [order, setOrder] = useState('1');

  const load = async () => {
    setCategories(await listCategories(true));
  };

  useEffect(() => {
    void load();
  }, []);

  const openModal = (cat?: CategoryRecord) => {
    if (cat) {
      setEditing(cat);
      setName(cat.name);
      setDesc(cat.description || '');
      setSubs((cat.subcategories || []).join(', '));
      setOrder(String(cat.order));
    } else {
      setEditing(null);
      setName('');
      setDesc('');
      setSubs('');
      setOrder(String(categories.length + 1));
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !name.trim()) return;
    const now = new Date().toISOString();
    const id = editing?.id || createClientId('cat');
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    await upsertCategoryAdmin({
      id,
      name: name.trim(),
      slug: slug || 'general',
      description: desc.trim() || undefined,
      subcategories: subs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20),
      order: Number(order) || 1,
      isActive: editing ? editing.isActive : true,
      createdAt: editing?.createdAt || now,
      updatedAt: now,
    });
    await appendAuditLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action: editing ? 'category_updated' : 'category_created',
      targetType: 'category',
      targetId: id,
      result: 'success',
      summary: name.trim(),
    });
    setModalOpen(false);
    await load();
    showToast('Category saved.', 'success');
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Categories</h1>
            <p className="text-sm text-[#A0A7B1]">Organize discovery topics and subcategories.</p>
          </div>
          <Button onClick={() => openModal()}>
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="rounded-xl bg-[#15191F] border border-[#2B323C] p-5 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono tabular-nums text-[#A0A7B1]">#{cat.order}</span>
                  <h2 className="text-base font-semibold text-[#F5F5F2]">{cat.name}</h2>
                  <span className={`text-xs ${cat.isActive ? 'text-[#55B88A]' : 'text-[#A0A7B1]'}`}>
                    {cat.isActive ? 'Active' : 'Hidden'}
                  </span>
                </div>
                {cat.description && <p className="text-xs text-[#A0A7B1]">{cat.description}</p>}
                {(cat.subcategories?.length || 0) > 0 && (
                  <p className="text-xs text-[#A0A7B1]">Subcategories: {cat.subcategories!.join(' · ')}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button size="sm" variant="secondary" onClick={() => openModal(cat)}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await upsertCategoryAdmin({ ...cat, isActive: !cat.isActive, updatedAt: new Date().toISOString() });
                    await load();
                  }}
                >
                  {cat.isActive ? 'Disable' : 'Enable'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Category' : 'Add Category'}>
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Display Order" type="number" min={1} value={order} onChange={(e) => setOrder(e.target.value)} />
          <Textarea label="Description" rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} />
          <Input
            label="Subcategories (comma-separated)"
            placeholder="Short Films, Animation, Essays"
            value={subs}
            onChange={(e) => setSubs(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Category</Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}

export function AdminReportsPage() {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [reports, setReports] = useState<ReportRecord[]>([]);

  const load = async () => {
    setReports(await listReportsAdmin());
  };

  useEffect(() => {
    void load();
  }, []);

  const handleResolve = async (rep: ReportRecord, status: 'resolved' | 'dismissed') => {
    if (!firebaseUser) return;
    await resolveReportAdmin({
      reportId: rep.id,
      status,
      resolvedByUid: firebaseUser.uid,
    });
    await appendAuditLog({
      actorUid: firebaseUser.uid,
      actorEmail: firebaseUser.email || undefined,
      action: `report_${status}`,
      targetType: 'report',
      targetId: rep.id,
      result: 'success',
      summary: `Reason: ${rep.reason}`,
    });
    await load();
    showToast(`Report marked ${status}.`, 'success');
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Reports Queue</h1>
          <p className="text-sm text-[#A0A7B1]">Review member flags for broken links or policy issues.</p>
        </div>

        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="rounded-xl bg-[#15191F] border border-[#2B323C] p-8 text-center text-sm text-[#A0A7B1]">
              No reports in the queue.
            </div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="rounded-xl bg-[#15191F] border border-[#2B323C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#F5F5F2]">
                    <span className="capitalize">{rep.reason.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-xs font-mono text-[#F07845]">Video {rep.videoId.slice(0, 12)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-xs text-[#A0A7B1]">{rep.status}</span>
                  </div>
                  {rep.details && <p className="text-xs text-[#A0A7B1]">{rep.details}</p>}
                  <div className="text-[11px] font-mono tabular-nums text-[#A0A7B1]">
                    {formatShortDateTime(rep.createdAt)}
                  </div>
                </div>
                {(rep.status === 'open' || rep.status === 'reviewing') && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" onClick={() => void handleResolve(rep, 'resolved')}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Resolve</span>
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => void handleResolve(rep, 'dismissed')}>
                      Dismiss
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    listAuditLogsAdmin().then(setLogs).catch(() => setLogs([]));
  }, []);

  const filtered = logs.filter((l) =>
    `${l.action} ${l.targetType} ${l.summary || ''}`.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#F5F5F2] tracking-tight">Audit Logs</h1>
            <p className="text-sm text-[#A0A7B1]">Immutable record of security and moderation actions.</p>
          </div>
          <div className="w-full sm:w-64">
            <Input
              aria-label="Filter audit logs"
              placeholder="Filter actions..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-[#15191F] border border-[#2B323C] overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#2B323C] text-xs text-[#A0A7B1]">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Result</th>
                <th className="px-4 py-3 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2B323C]">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-[#1D232B]/50">
                  <td className="px-4 py-3 text-xs font-mono tabular-nums text-[#A0A7B1] whitespace-nowrap">
                    {formatShortDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-[#F5F5F2]">{log.action}</td>
                  <td className="px-4 py-3 text-xs text-[#A0A7B1]">
                    {log.targetType}: {log.targetId.slice(0, 14)}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className={log.result === 'success' ? 'text-[#55B88A]' : 'text-[#E16A6A]'}>
                      {log.result}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#A0A7B1]">{log.summary || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
