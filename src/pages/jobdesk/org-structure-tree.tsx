import {
  ArrowRight,
  GitBranch,
  Maximize2,
  Minus,
  Network,
  Plus,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'react-router';
import { BottomAction } from '../../components/bottom-action';
import { LinkButton } from '../../components/button';
import { EmptyState } from '../../components/empty-state';
import { isRegulatedJobDeskRole } from '../../features/organization/direksi-policy';
import {
  getOrgNodeId,
  type OrgTreeNode,
} from '../../features/organization/org-hierarchy';
import {
  collectCollapsibleRoleCodes,
  computeOrgMindMapLayout,
  getAncestorRoleCodes,
  type MindMapNodePosition,
  type OrgDiagramMode,
} from '../../features/organization/org-mindmap-layout';

export interface OrgStructureTreeProps {
  nodes: readonly OrgTreeNode[];
  departmentFilterCode?: string;
  query?: string;
  showDepartmentLabel?: boolean;
  onResetFilters?: () => void;
}

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 1.4;
const ZOOM_STEP = 0.15;
const MOBILE_MIN_INITIAL_ZOOM = 0.65;
const ORGCHART_MIN_INITIAL_ZOOM = 0.58;

function clampZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100;
}

function nodeMatchesFilter(
  node: OrgTreeNode,
  normalizedQuery: string,
  departmentFilterCode: string,
): boolean {
  const matchesDept =
    !departmentFilterCode || node.role.departmentCode === departmentFilterCode;
  if (!matchesDept) return false;

  if (!normalizedQuery) return true;

  return (
    node.role.title.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
    node.role.code.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
    node.role.department.toLocaleLowerCase('id-ID').includes(normalizedQuery) ||
    (node.displayTitle?.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false) ||
    (node.displaySubtitle?.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false) ||
    (node.parentDisplayTitle?.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false) ||
    (node.person?.fullName.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false) ||
    (node.person?.employeeCode.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false) ||
    (node.person?.position.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false) ||
    (node.parentRole?.title.toLocaleLowerCase('id-ID').includes(normalizedQuery) ?? false)
  );
}

function filterTreeNodes(
  nodes: readonly OrgTreeNode[],
  normalizedQuery: string,
  departmentFilterCode: string,
): OrgTreeNode[] {
  if (!normalizedQuery && !departmentFilterCode) {
    return [...nodes];
  }

  const filtered: OrgTreeNode[] = [];
  for (const node of nodes) {
    const filteredChildren = filterTreeNodes(
      node.children,
      normalizedQuery,
      departmentFilterCode,
    );
    const selfMatches = nodeMatchesFilter(node, normalizedQuery, departmentFilterCode);
    if (selfMatches || filteredChildren.length > 0) {
      filtered.push({
        ...node,
        children: filteredChildren,
      });
    }
  }
  return filtered;
}

function findNodeByCode(
  nodes: readonly OrgTreeNode[],
  targetCode: string | null,
): OrgTreeNode | null {
  if (!targetCode) return null;
  for (const node of nodes) {
    if (getOrgNodeId(node) === targetCode) return node;
    const found = findNodeByCode(node.children, targetCode);
    if (found) return found;
  }
  return null;
}

function collectNodeCodes(nodes: readonly OrgTreeNode[]): Set<string> {
  const result = new Set<string>();
  const visit = (node: OrgTreeNode) => {
    result.add(getOrgNodeId(node));
    for (const child of node.children) {
      visit(child);
    }
  };
  for (const node of nodes) {
    visit(node);
  }
  return result;
}

export function OrgStructureTree({
  nodes,
  departmentFilterCode = '',
  query = '',
  showDepartmentLabel = true,
  onResetFilters,
}: OrgStructureTreeProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  const [mode, setMode] = useState<OrgDiagramMode>('orgchart');
  const [collapsedCodes, setCollapsedCodes] = useState<Set<string>>(() => new Set());
  const [selectedRoleCode, setSelectedRoleCode] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [hasCustomZoom, setHasCustomZoom] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);

  const normalizedQuery = query.trim().toLocaleLowerCase('id-ID');
  const isFiltered = Boolean(normalizedQuery || departmentFilterCode);

  const filteredNodes = useMemo(
    () => filterTreeNodes(nodes, normalizedQuery, departmentFilterCode),
    [nodes, normalizedQuery, departmentFilterCode],
  );

  const effectiveCollapsed = useMemo(
    () => (isFiltered ? new Set<string>() : collapsedCodes),
    [isFiltered, collapsedCodes],
  );

  const layout = useMemo(
    () =>
      computeOrgMindMapLayout(filteredNodes, {
        mode,
        collapsedCodes: effectiveCollapsed,
      }),
    [filteredNodes, mode, effectiveCollapsed],
  );

  const allNodesMap = useMemo(() => collectNodeCodes(filteredNodes), [filteredNodes]);

  const effectiveSelectedCode = useMemo(() => {
    if (selectedRoleCode && allNodesMap.has(selectedRoleCode)) {
      return selectedRoleCode;
    }
    return null;
  }, [selectedRoleCode, allNodesMap]);

  const selectedNode = useMemo(
    () => findNodeByCode(filteredNodes, effectiveSelectedCode),
    [filteredNodes, effectiveSelectedCode],
  );

  const highlightedAncestors = useMemo(
    () => getAncestorRoleCodes(filteredNodes, effectiveSelectedCode),
    [filteredNodes, effectiveSelectedCode],
  );

  const collapsibleCodes = useMemo(
    () => collectCollapsibleRoleCodes(filteredNodes),
    [filteredNodes],
  );

  const fitDiagramToViewport = useCallback(
    (forceFitAll = false) => {
      const viewport = viewportRef.current;
      if (!viewport || layout.canvasWidth <= 0) return;

      const availableWidth = Math.max(viewport.clientWidth - 24, 280);
      const ratio = availableWidth / layout.canvasWidth;
      const isNarrowViewport = viewport.clientWidth < 640;

      let rawZoom = Math.min(1, ratio);
      if (!forceFitAll) {
        if (isNarrowViewport) {
          rawZoom = Math.max(MOBILE_MIN_INITIAL_ZOOM, rawZoom);
        } else if (mode === 'orgchart') {
          rawZoom = Math.max(ORGCHART_MIN_INITIAL_ZOOM, rawZoom);
        }
      }

      const targetZoom = clampZoom(rawZoom);
      setZoom(targetZoom);
      setHasCustomZoom(false);

      const rootNode = layout.nodes[0];
      requestAnimationFrame(() => {
        const currentViewport = viewportRef.current;
        if (!currentViewport || !rootNode) return;
        if (mode === 'mindmap') {
          const rootCenterY = (rootNode.y + rootNode.height / 2) * targetZoom;
          const targetTop = Math.max(0, rootCenterY - currentViewport.clientHeight / 2);
          currentViewport.scrollTo({ left: 0, top: targetTop, behavior: 'auto' });
        } else {
          const rootCenterX = (rootNode.x + rootNode.width / 2) * targetZoom;
          const targetLeft = Math.max(0, rootCenterX - currentViewport.clientWidth / 2);
          currentViewport.scrollTo({ left: targetLeft, top: 0, behavior: 'auto' });
        }
      });
    },
    [layout.canvasWidth, layout.nodes, mode],
  );

  useEffect(() => {
    if (hasCustomZoom) return;
    fitDiagramToViewport(false);
  }, [fitDiagramToViewport, hasCustomZoom]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;

    const observer = new ResizeObserver(() => {
      if (hasCustomZoom) return;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        fitDiagramToViewport();
      });
    });
    observer.observe(viewport);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [fitDiagramToViewport, hasCustomZoom]);

  function handleToggleCollapse(roleCode: string) {
    setCollapsedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(roleCode)) {
        next.delete(roleCode);
      } else {
        next.add(roleCode);
      }
      return next;
    });
  }

  function handleExpandAll() {
    setCollapsedCodes(new Set());
  }

  function handleCollapseToDivisions() {
    const subBranchCodes = new Set<string>();
    const visit = (node: OrgTreeNode) => {
      if (node.depth >= 1 && node.children.length > 0) {
        subBranchCodes.add(getOrgNodeId(node));
      }
      for (const child of node.children) {
        visit(child);
      }
    };
    for (const root of nodes) {
      visit(root);
    }
    setCollapsedCodes(subBranchCodes);
  }

  function handleModeChange(nextMode: OrgDiagramMode) {
    setMode(nextMode);
    setHasCustomZoom(false);
  }

  function handleZoomDelta(delta: number) {
    setHasCustomZoom(true);
    setZoom((prev) => clampZoom(prev + delta));
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select')) return;

    const viewport = viewportRef.current;
    if (!viewport) return;

    dragStateRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    };
    setIsDragging(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragStateRef.current.active) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    const dx = event.clientX - dragStateRef.current.startX;
    const dy = event.clientY - dragStateRef.current.startY;
    viewport.scrollLeft = dragStateRef.current.scrollLeft - dx;
    viewport.scrollTop = dragStateRef.current.scrollTop - dy;
  }

  function handlePointerEnd() {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDragging(false);
  }

  if (filteredNodes.length === 0) {
    return (
      <EmptyState
        title="Posisi dalam struktur tidak ditemukan"
        description="Tidak ada posisi pada struktur organisasi yang cocok dengan filter atau kata kunci pencarian."
        action={
          onResetFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="text-sm font-medium text-brand hover:underline cursor-pointer"
            >
              Reset filter struktur
            </button>
          ) : undefined
        }
      />
    );
  }

  const totalVisibleNodes = layout.nodes.length;
  const totalBranchNodes = allNodesMap.size;
  const hasAnyCollapsed = collapsibleCodes.some((code) => effectiveCollapsed.has(code));
  const scaledWidth = Math.max(Math.round(layout.canvasWidth * zoom), 320);
  const scaledHeight = Math.max(Math.round(layout.canvasHeight * zoom), 280);

  return (
    <div className="space-y-3" data-testid="org-mindmap-container">
      {/* Interactive Mind-Map Viewport */}
      <div className="border border-border-base rounded-lg bg-surface overflow-hidden">
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onPointerLeave={handlePointerEnd}
          role="region"
          aria-label="Diagram mind map struktur organisasi"
          style={{
            backgroundImage: 'radial-gradient(#dbe3ef 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
          className={`relative w-full h-[calc(100dvh-300px)] sm:h-[calc(100dvh-305px)] min-h-[300px] max-h-[580px] overflow-auto custom-scrollbar bg-[#fbfcfe] select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div
            style={{
              width: `${scaledWidth}px`,
              height: `${scaledHeight}px`,
            }}
            className="relative"
          >
            <div
              style={{
                width: `${layout.canvasWidth}px`,
                height: `${layout.canvasHeight}px`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              className="relative"
            >
              {/* Connector Layer */}
              <svg
                width={layout.canvasWidth}
                height={layout.canvasHeight}
                viewBox={`0 0 ${layout.canvasWidth} ${layout.canvasHeight}`}
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
              >
                {layout.edges.map((edge) => {
                  const isActivePath =
                    effectiveSelectedCode !== null &&
                    highlightedAncestors.has(edge.fromId) &&
                    highlightedAncestors.has(edge.toId);
                  return (
                    <path
                      key={edge.id}
                      d={edge.path}
                      fill="none"
                      stroke={isActivePath ? '#2563eb' : '#cbd5e1'}
                      strokeWidth={isActivePath ? 2.25 : 1.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
              </svg>

              {/* Node Cards Layer */}
              {layout.nodes.map((item: MindMapNodePosition) => {
                const { node } = item;
                const nodeId = getOrgNodeId(node);
                const regulated = isRegulatedJobDeskRole(node.role);
                const isSelected = effectiveSelectedCode === nodeId;
                const isInPath = highlightedAncestors.has(nodeId);
                const cardTitle = node.displayTitle ?? node.role.title;
                const cardSubtitle =
                  node.displaySubtitle ??
                  `${showDepartmentLabel ? `${node.role.department} · ` : ''}${node.role.code}`;

                const togglePositionClass =
                  mode === 'mindmap'
                    ? '-right-3 top-1/2 -translate-y-1/2'
                    : 'left-1/2 -bottom-3 -translate-x-1/2';

                return (
                  <div
                    key={nodeId}
                    data-testid={`org-node-${nodeId}`}
                    style={{
                      left: `${item.x}px`,
                      top: `${item.y}px`,
                      width: `${item.width}px`,
                      height: `${item.height}px`,
                    }}
                    className="absolute"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRoleCode((prev) =>
                          prev === nodeId ? null : nodeId,
                        )
                      }
                      aria-pressed={isSelected}
                      aria-label={`${cardTitle} (${cardSubtitle})`}
                      className={`w-full h-full text-left rounded-lg border px-3 py-1.5 flex flex-col justify-center gap-0.5 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                        !regulated
                          ? isSelected
                            ? 'bg-[#172033] text-white border-[#2563eb] ring-2 ring-[#60a5fa]/50'
                            : 'bg-[#172033] text-white border-[#172033] hover:bg-[#1e293b]'
                          : isSelected
                            ? 'bg-brand-soft border-brand ring-2 ring-[#60a5fa]/40'
                            : isInPath
                              ? 'bg-surface border-brand/70'
                              : 'bg-surface border-border-base hover:border-border-strong hover:bg-surface-subtle'
                      }`}
                    >
                      <span
                        className={`text-[13px] font-semibold leading-tight line-clamp-2 ${
                          !regulated ? 'text-white' : 'text-ink'
                        }`}
                      >
                        {cardTitle}
                      </span>
                      <span
                        className={`text-[11px] leading-tight truncate tabular-nums ${
                          !regulated ? 'text-slate-300' : 'text-ink-muted'
                        }`}
                      >
                        {cardSubtitle}
                      </span>
                    </button>

                    {item.hasChildren && !isFiltered ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleToggleCollapse(nodeId);
                        }}
                        aria-expanded={!item.isCollapsed}
                        aria-label={
                          item.isCollapsed
                            ? `Buka cabang ${cardTitle} (${item.totalDescendants} posisi)`
                            : `Tutup cabang ${cardTitle}`
                        }
                        className={`absolute ${togglePositionClass} z-10 min-w-[22px] h-[22px] px-1 rounded-full border border-border-strong bg-surface text-[11px] font-semibold text-ink hover:border-brand hover:text-brand flex items-center justify-center tabular-nums shadow-xs transition-colors duration-150 cursor-pointer`}
                      >
                        {item.isCollapsed ? `+${item.totalDescendants}` : '−'}
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Status / Selected Node Inspector Bar */}
        <div className="border-t border-border-base bg-surface px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {selectedNode ? (
            <>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-ink truncate">
                  {selectedNode.displayTitle
                    ? selectedNode.person?.isUnassignedBucket
                      ? `${selectedNode.displayTitle} (${selectedNode.role.title})`
                      : `${selectedNode.displayTitle} — ${selectedNode.person?.position || selectedNode.role.title}`
                    : selectedNode.role.title}
                </p>
                <p className="text-xs text-ink-secondary tabular-nums [overflow-wrap:anywhere]">
                  {selectedNode.role.department} · Kode {selectedNode.role.code}
                  {selectedNode.person?.employeeCode
                    ? ` · ID ${selectedNode.person.employeeCode}`
                    : ''}
                  {selectedNode.parentDisplayTitle || selectedNode.parentRole
                    ? ` · Atasan langsung: ${selectedNode.parentDisplayTitle ?? selectedNode.parentRole?.title}`
                    : ' · Puncak Struktur Organisasi'}
                  {selectedNode.children.length > 0
                    ? ` · Membawahi ${selectedNode.children.length} ${
                        selectedNode.role.code === 'SLS-SPV' ? 'Sales' : 'posisi'
                      }`
                    : ''}
                  {!isRegulatedJobDeskRole(selectedNode.role)
                    ? ' · Tidak diatur di Job Desk & SOP'
                    : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isRegulatedJobDeskRole(selectedNode.role) && selectedNode.department ? (
                  <>
                    <LinkButton
                      to={`/jobdesk/${selectedNode.department.slug}/${selectedNode.role.slug}`}
                      variant="primary"
                      size="sm"
                    >
                      <span>Buka Job Desk</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </LinkButton>
                    <Link
                      to={`/jobdesk/${selectedNode.department.slug}/${selectedNode.role.slug}?tab=kpi`}
                      className="inline-flex items-center px-3 py-1.5 rounded-lg border border-border-base text-xs font-medium text-ink hover:bg-surface-subtle transition-colors duration-150 whitespace-nowrap"
                    >
                      Lihat KPI
                    </Link>
                  </>
                ) : null}
                <button
                  type="button"
                  aria-label="Tutup detail posisi terpilih"
                  onClick={() => setSelectedRoleCode(null)}
                  className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors duration-150 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <p className="text-xs text-ink-secondary tabular-nums">
              Menampilkan {totalVisibleNodes}
              {totalVisibleNodes !== totalBranchNodes ? ` dari ${totalBranchNodes}` : ''} posisi dalam
              struktur · Klik posisi mana pun untuk melihat jalur atasan dan membuka Job Desk.
            </p>
          )}
        </div>
      </div>

      <BottomAction ariaLabel="Kontrol struktur organisasi">
        <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <div
              role="group"
              aria-label="Orientasi struktur organisasi"
              className="inline-flex items-center h-10 p-1 gap-1 rounded-lg bg-surface border border-border-base shrink-0"
            >
              <button
                type="button"
                onClick={() => handleModeChange('orgchart')}
                aria-pressed={mode === 'orgchart'}
                aria-label="Bagan Hierarki"
                title="Bagan Hierarki"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors duration-150 cursor-pointer ${
                  mode === 'orgchart'
                    ? 'bg-brand text-white'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <Network className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('mindmap')}
                aria-pressed={mode === 'mindmap'}
                aria-label="Mind Map"
                title="Mind Map"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors duration-150 cursor-pointer ${
                  mode === 'mindmap'
                    ? 'bg-brand text-white'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <GitBranch className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {!isFiltered ? (
              <div className="inline-flex items-center h-10 rounded-lg bg-surface border border-border-base divide-x divide-border-base shrink-0">
                <button
                  type="button"
                  onClick={handleCollapseToDivisions}
                  aria-label="Ringkas Divisi"
                  className="h-full px-2 sm:px-3 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-l-lg whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
                >
                  <span className="sm:hidden">Ringkas</span>
                  <span className="hidden sm:inline">Ringkas Divisi</span>
                </button>
                <button
                  type="button"
                  onClick={handleExpandAll}
                  disabled={!hasAnyCollapsed}
                  aria-label="Buka Semua"
                  className="h-full px-2 sm:px-3 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle disabled:opacity-45 disabled:pointer-events-none rounded-r-lg whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
                >
                  <span className="sm:hidden">Semua</span>
                  <span className="hidden sm:inline">Buka Semua</span>
                </button>
              </div>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Kontrol perbesaran bagan"
            className="inline-flex items-center h-10 rounded-lg bg-surface border border-border-base divide-x divide-border-base shrink-0"
          >
            <button
              type="button"
              aria-label="Perkecil bagan"
              onClick={() => handleZoomDelta(-ZOOM_STEP)}
              disabled={zoom <= MIN_ZOOM}
              className="h-full px-2 sm:px-2.5 text-ink-secondary hover:text-ink hover:bg-surface-subtle disabled:opacity-40 disabled:pointer-events-none rounded-l-lg transition-colors duration-150 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <span className="px-2 sm:px-2.5 text-xs font-medium text-ink tabular-nums select-none whitespace-nowrap">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              aria-label="Perbesar bagan"
              onClick={() => handleZoomDelta(ZOOM_STEP)}
              disabled={zoom >= MAX_ZOOM}
              className="h-full px-2 sm:px-2.5 text-ink-secondary hover:text-ink hover:bg-surface-subtle disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Pas Layar"
              onClick={() => fitDiagramToViewport(true)}
              className="inline-flex items-center justify-center gap-1.5 h-full px-2.5 sm:px-3 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-r-lg whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Pas Layar</span>
            </button>
          </div>
        </div>
      </BottomAction>
    </div>
  );
}
