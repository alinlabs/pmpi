import assert from 'node:assert/strict';
import test from 'node:test';
import rawDepartments from '../../data/json/departments.json';
import rawJobRoles from '../../data/json/job-roles.json';
import { departmentCatalogSchema } from '../../data/schemas/department-schema';
import { jobRoleCatalogSchema } from '../../data/schemas/job-role-schema';
import {
  isRegulatedJobDeskDepartment,
  isRegulatedJobDeskRole,
  isRegulatedSopDepartment,
} from './direksi-policy';
import { buildOrgTree } from './org-hierarchy';
import {
  computeOrgMindMapLayout,
  getAncestorRoleCodes,
  type MindMapNodePosition,
} from './org-mindmap-layout';

const departments = departmentCatalogSchema.parse(rawDepartments).items;
const jobRoles = jobRoleCatalogSchema.parse(rawJobRoles).items;
const fullTree = buildOrgTree(departments, jobRoles);

function assertNoOverlappingNodes(nodes: readonly MindMapNodePosition[]) {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x;
      const overlapsY = a.y < b.y + b.height && a.y + a.height > b.y;
      assert.equal(
        overlapsX && overlapsY,
        false,
        `Node ${a.id} (${a.x},${a.y}) overlaps node ${b.id} (${b.x},${b.y})`,
      );
    }
  }
}

test('direksi-policy excludes Direksi from Job Desk & SOP while keeping operational units', () => {
  assert.equal(isRegulatedJobDeskDepartment('DIR'), false);
  assert.equal(isRegulatedSopDepartment('DIR'), false);
  assert.equal(isRegulatedJobDeskDepartment('PA'), true);
  assert.equal(isRegulatedJobDeskDepartment('HRGA'), true);

  const director = jobRoles.find((r) => r.code === 'DIR-DIR');
  const pa = jobRoles.find((r) => r.code === 'PA-PA');
  assert.ok(director);
  assert.ok(pa);
  assert.equal(isRegulatedJobDeskRole(director), false);
  assert.equal(isRegulatedJobDeskRole(pa), true);
});

test('computeOrgMindMapLayout renders all 41 roles without overlap in mindmap and orgchart modes', () => {
  const mindMapLayout = computeOrgMindMapLayout(fullTree, { mode: 'mindmap' });
  assert.equal(mindMapLayout.nodes.length, 41);
  assert.equal(mindMapLayout.edges.length, 40);
  assert.equal(mindMapLayout.nodes[0]?.id, 'DIR-DIR');
  assertNoOverlappingNodes(mindMapLayout.nodes);

  for (const edge of mindMapLayout.edges) {
    assert.ok(edge.endX > edge.startX, `Expected left-to-right edge for ${edge.id}`);
    assert.ok(edge.path.includes('C '), `Expected Bezier curve for mindmap edge ${edge.id}`);
  }

  const orgChartLayout = computeOrgMindMapLayout(fullTree, { mode: 'orgchart' });
  assert.equal(orgChartLayout.nodes.length, 41);
  assert.equal(orgChartLayout.edges.length, 40);
  assertNoOverlappingNodes(orgChartLayout.nodes);

  for (const edge of orgChartLayout.edges) {
    assert.ok(edge.endY > edge.startY, `Expected top-down edge for ${edge.id}`);
  }
});

test('computeOrgMindMapLayout collapses branches cleanly and traces ancestor path', () => {
  const collapsed = computeOrgMindMapLayout(fullTree, {
    mode: 'mindmap',
    collapsedCodes: new Set(['HRGA-SPV', 'FAT-MGR']),
  });

  // HRGA-SPV hides 5 descendants; FAT-MGR hides 8 descendants => 41 - 13 = 28 visible nodes
  assert.equal(collapsed.nodes.length, 28);
  assertNoOverlappingNodes(collapsed.nodes);

  const hrgaNode = collapsed.nodes.find((n) => n.id === 'HRGA-SPV');
  assert.equal(hrgaNode?.isCollapsed, true);
  assert.equal(hrgaNode?.totalDescendants, 5);

  const ancestors = getAncestorRoleCodes(fullTree, 'SLS-SLS');
  assert.deepEqual(Array.from(ancestors), [
    'DIR-DIR',
    'SLS-NSM',
    'SLS-MGR',
    'SLS-SPV',
    'SLS-SLS',
  ]);
});

test('computeOrgMindMapLayout renders 6 Sales SPV branches and assigned Sales without overlap', () => {
  const mkEmp = (id: string, employeeCode: string, fullName: string, position: string, supId?: string) => ({
    id,
    schemaVersion: 4 as const,
    employeeCode,
    nationalId: `317100000000${employeeCode.slice(-4)}`,
    fullName,
    position,
    department: 'Sales',
    directSupervisorEmployeeId: supId,
    isActive: true,
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  });

  const expandedTree = buildOrgTree(departments, jobRoles, [
    mkEmp('emp-151160003', '151160003', 'Katoni', 'Supervisor Area 01'),
    mkEmp('emp-151190003', '151190003', 'Haddy Pratama', 'Supervisor Area 04'),
    mkEmp('emp-151250008', '151250008', 'Sevtian Maulana', 'Supervisor Area 01'),
    mkEmp('emp-151250015', '151250015', 'Hasan Maulana', 'Supervisor Area 05'),
    mkEmp('emp-151250021', '151250021', 'Muhammad Aldy Purnama R', 'Supervisor Area 03'),
    mkEmp('emp-151250024', '151250024', 'Arther Abneer Kasenda', 'Supervisor Area 02'),
    mkEmp('emp-151160005', '151160005', 'Carsim', 'Sales Cirebon Barat', 'emp-151160003'),
    mkEmp('emp-151190001', '151190001', 'Abdul Hakim', 'Sales Serang', 'emp-151190003'),
  ]);

  const orgLayout = computeOrgMindMapLayout(expandedTree, { mode: 'orgchart' });
  assertNoOverlappingNodes(orgLayout.nodes);

  const mindLayout = computeOrgMindMapLayout(expandedTree, { mode: 'mindmap' });
  assertNoOverlappingNodes(mindLayout.nodes);

  const ancestors = getAncestorRoleCodes(expandedTree, 'SLS-SLS::emp-151160005');
  assert.deepEqual(Array.from(ancestors), [
    'DIR-DIR',
    'SLS-NSM',
    'SLS-MGR',
    'SLS-SPV::emp-151160003',
    'SLS-SLS::emp-151160005',
  ]);
});
