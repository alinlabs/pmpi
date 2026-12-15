import { getOrgNodeId, type OrgTreeNode } from './org-hierarchy';

export type OrgDiagramMode = 'mindmap' | 'orgchart';

export interface MindMapNodePosition {
  id: string;
  node: OrgTreeNode;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  hasChildren: boolean;
  isCollapsed: boolean;
  totalDescendants: number;
  directChildrenCount: number;
}

export interface MindMapEdge {
  id: string;
  fromId: string;
  toId: string;
  path: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface MindMapLayoutResult {
  mode: OrgDiagramMode;
  nodes: MindMapNodePosition[];
  edges: MindMapEdge[];
  canvasWidth: number;
  canvasHeight: number;
  padding: number;
}

export interface MindMapLayoutOptions {
  mode: OrgDiagramMode;
  collapsedCodes?: ReadonlySet<string>;
}

const NODE_DIMENSIONS: Record<
  OrgDiagramMode,
  { width: number; height: number; levelGap: number; siblingGap: number; padding: number }
> = {
  mindmap: {
    width: 204,
    height: 66,
    levelGap: 60,
    siblingGap: 10,
    padding: 32,
  },
  orgchart: {
    width: 184,
    height: 70,
    levelGap: 48,
    siblingGap: 14,
    padding: 32,
  },
};

export function countSubtreeDescendants(node: OrgTreeNode): number {
  let count = 0;
  for (const child of node.children) {
    count += 1 + countSubtreeDescendants(child);
  }
  return count;
}

export function collectCollapsibleRoleCodes(nodes: readonly OrgTreeNode[]): string[] {
  const codes: string[] = [];
  const visit = (node: OrgTreeNode) => {
    if (node.children.length > 0) {
      codes.push(getOrgNodeId(node));
      for (const child of node.children) {
        visit(child);
      }
    }
  };
  for (const root of nodes) {
    visit(root);
  }
  return codes;
}

export function getAncestorRoleCodes(
  nodes: readonly OrgTreeNode[],
  targetCode: string | null,
): Set<string> {
  const ancestors = new Set<string>();
  if (!targetCode) return ancestors;

  const visit = (node: OrgTreeNode, trail: string[]): boolean => {
    const nodeId = getOrgNodeId(node);
    const nextTrail = [...trail, nodeId];
    if (nodeId === targetCode) {
      for (const code of nextTrail) {
        ancestors.add(code);
      }
      return true;
    }
    for (const child of node.children) {
      if (visit(child, nextTrail)) return true;
    }
    return false;
  };

  for (const root of nodes) {
    if (visit(root, [])) break;
  }
  return ancestors;
}

interface InternalTreeBox {
  orgNode: OrgTreeNode;
  visibleChildren: InternalTreeBox[];
  depth: number;
  isCollapsed: boolean;
  totalDescendants: number;
  breadthSize: number;
  x: number;
  y: number;
}

function buildInternalTree(
  orgNode: OrgTreeNode,
  depth: number,
  collapsedCodes: ReadonlySet<string>,
  nodeBreadth: number,
  siblingGap: number,
): InternalTreeBox {
  const hasChildren = orgNode.children.length > 0;
  const isCollapsed = hasChildren && collapsedCodes.has(getOrgNodeId(orgNode));
  const visibleChildren = isCollapsed
    ? []
    : orgNode.children.map((child) =>
        buildInternalTree(child, depth + 1, collapsedCodes, nodeBreadth, siblingGap),
      );

  let childrenBreadthSum = 0;
  for (let i = 0; i < visibleChildren.length; i++) {
    childrenBreadthSum += visibleChildren[i].breadthSize;
    if (i > 0) {
      childrenBreadthSum += siblingGap;
    }
  }

  const breadthSize = Math.max(nodeBreadth, childrenBreadthSum);

  return {
    orgNode,
    visibleChildren,
    depth,
    isCollapsed,
    totalDescendants: countSubtreeDescendants(orgNode),
    breadthSize,
    x: 0,
    y: 0,
  };
}

function assignCoordinatesMindMap(
  box: InternalTreeBox,
  depthOffset: number,
  breadthStart: number,
  metrics: typeof NODE_DIMENSIONS.mindmap,
) {
  box.x = depthOffset + box.depth * (metrics.width + metrics.levelGap);

  if (box.visibleChildren.length === 0) {
    box.y = breadthStart + (box.breadthSize - metrics.height) / 2;
    return;
  }

  let cursorY = breadthStart;
  for (let i = 0; i < box.visibleChildren.length; i++) {
    const child = box.visibleChildren[i];
    assignCoordinatesMindMap(child, depthOffset, cursorY, metrics);
    cursorY += child.breadthSize + metrics.siblingGap;
  }

  const firstChild = box.visibleChildren[0];
  const lastChild = box.visibleChildren[box.visibleChildren.length - 1];
  const childrenMidY =
    (firstChild.y + metrics.height / 2 + (lastChild.y + metrics.height / 2)) / 2;
  box.y = childrenMidY - metrics.height / 2;
}

function assignCoordinatesOrgChart(
  box: InternalTreeBox,
  breadthStart: number,
  depthOffset: number,
  metrics: typeof NODE_DIMENSIONS.orgchart,
) {
  box.y = depthOffset + box.depth * (metrics.height + metrics.levelGap);

  if (box.visibleChildren.length === 0) {
    box.x = breadthStart + (box.breadthSize - metrics.width) / 2;
    return;
  }

  let cursorX = breadthStart;
  for (let i = 0; i < box.visibleChildren.length; i++) {
    const child = box.visibleChildren[i];
    assignCoordinatesOrgChart(child, cursorX, depthOffset, metrics);
    cursorX += child.breadthSize + metrics.siblingGap;
  }

  const firstChild = box.visibleChildren[0];
  const lastChild = box.visibleChildren[box.visibleChildren.length - 1];
  const childrenMidX =
    (firstChild.x + metrics.width / 2 + (lastChild.x + metrics.width / 2)) / 2;
  box.x = childrenMidX - metrics.width / 2;
}

export function computeOrgMindMapLayout(
  roots: readonly OrgTreeNode[],
  options: MindMapLayoutOptions,
): MindMapLayoutResult {
  const mode = options.mode;
  const collapsedCodes = options.collapsedCodes ?? new Set<string>();
  const metrics = NODE_DIMENSIONS[mode];

  if (roots.length === 0) {
    return {
      mode,
      nodes: [],
      edges: [],
      canvasWidth: 0,
      canvasHeight: 0,
      padding: metrics.padding,
    };
  }

  const nodeBreadth = mode === 'mindmap' ? metrics.height : metrics.width;
  const internalRoots = roots.map((root) =>
    buildInternalTree(root, 0, collapsedCodes, nodeBreadth, metrics.siblingGap),
  );

  let cursor = metrics.padding;
  for (let i = 0; i < internalRoots.length; i++) {
    const rootBox = internalRoots[i];
    if (mode === 'mindmap') {
      assignCoordinatesMindMap(rootBox, metrics.padding, cursor, metrics);
    } else {
      assignCoordinatesOrgChart(rootBox, cursor, metrics.padding, metrics);
    }
    cursor += rootBox.breadthSize + metrics.siblingGap * 2;
  }

  const nodes: MindMapNodePosition[] = [];
  const edges: MindMapEdge[] = [];

  let maxRight = 0;
  let maxBottom = 0;

  const collect = (box: InternalTreeBox) => {
    const id = getOrgNodeId(box.orgNode);
    nodes.push({
      id,
      node: box.orgNode,
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: metrics.width,
      height: metrics.height,
      depth: box.depth,
      hasChildren: box.orgNode.children.length > 0,
      isCollapsed: box.isCollapsed,
      totalDescendants: box.totalDescendants,
      directChildrenCount: box.orgNode.children.length,
    });

    maxRight = Math.max(maxRight, box.x + metrics.width);
    maxBottom = Math.max(maxBottom, box.y + metrics.height);

    for (const child of box.visibleChildren) {
      const childId = getOrgNodeId(child.orgNode);
      if (mode === 'mindmap') {
        const startX = Math.round(box.x + metrics.width);
        const startY = Math.round(box.y + metrics.height / 2);
        const endX = Math.round(child.x);
        const endY = Math.round(child.y + metrics.height / 2);
        const midX = Math.round((startX + endX) / 2);
        const path = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
        edges.push({
          id: `${id}->${childId}`,
          fromId: id,
          toId: childId,
          path,
          startX,
          startY,
          endX,
          endY,
        });
      } else {
        const startX = Math.round(box.x + metrics.width / 2);
        const startY = Math.round(box.y + metrics.height);
        const endX = Math.round(child.x + metrics.width / 2);
        const endY = Math.round(child.y);
        const midY = Math.round((startY + endY) / 2);
        const path = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
        edges.push({
          id: `${id}->${childId}`,
          fromId: id,
          toId: childId,
          path,
          startX,
          startY,
          endX,
          endY,
        });
      }
      collect(child);
    }
  };

  for (const rootBox of internalRoots) {
    collect(rootBox);
  }

  return {
    mode,
    nodes,
    edges,
    canvasWidth: Math.ceil(maxRight + metrics.padding),
    canvasHeight: Math.ceil(maxBottom + metrics.padding),
    padding: metrics.padding,
  };
}
