import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDays, format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { calculateCriticalPath } from '../../core/algorithms/graph-cpm.algorithm';
import {
  DependencyType,
  DiagramNodeType,
  PriorityLevel,
  VisualAnnotation,
  VisualEdge,
  VisualGroup,
  VisualNode,
  VisualWorkspaceState,
} from '../../core/models/project.model';
import { ElkLayoutService } from '../../core/services/elk-layout.service';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { nodeDimensionsForType } from '../../core/utilities/workspace-sync.util';
import { IconComponent } from '../../shared/components/icon/icon.component';

type CanvasTool = 'select' | 'pan' | 'add-node' | 'connect' | 'annotate' | 'group' | 'delete';

@Component({
  selector: 'app-visual-workspace',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon">
          <app-icon name="network" [size]="22" />
        </div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a structured project to launch the interactive SVG Visual Workspace.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      <!-- Workspace Header & Toolbar -->
      <div class="fp-ws-toolbar fp-card mb-2">
        <div class="d-flex flex-wrap align-items-center gap-1">
          <!-- Primary Canvas Tools -->
          @for (t of tools; track t.id) {
            <button
              type="button"
              class="fp-tool-btn"
              [class.active]="activeTool() === t.id"
              (click)="setTool(t.id)"
              [title]="t.label"
            >
              <app-icon [name]="t.icon" [size]="15" />
              <span class="d-none d-xl-inline">{{ t.shortLabel }}</span>
            </button>
          }

          <div class="fp-vsep"></div>

          <!-- Node Type Selector (used for Add Node & Quick Spawn) -->
          <select
            class="fp-select"
            style="width: auto; padding: 5px 9px; font-size: 12px"
            [(ngModel)]="newNodeType"
            title="Node type to add"
          >
            @for (nt of nodeTypes; track nt.value) {
              <option [value]="nt.value">{{ nt.label }}</option>
            }
          </select>
          <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="spawnNodeAtCenter()" title="Add node immediately">
            <app-icon name="plus" [size]="14" />
            <span>Add Node</span>
          </button>

          <!-- Connection Type Selector -->
          <select
            class="fp-select"
            style="width: auto; padding: 5px 9px; font-size: 12px"
            [(ngModel)]="newEdgeType"
            title="Connection dependency type"
          >
            <option value="sequential">Sequential Link</option>
            <option value="conditional">Conditional Link</option>
            <option value="blocking">Blocking Link</option>
            <option value="informational">Informational Link</option>
            <option value="parent-child">Parent-Child Link</option>
          </select>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-1">
          <button
            type="button"
            class="fp-btn fp-btn-sm"
            [disabled]="selectedNodeIds().length === 0"
            (click)="duplicateSelectedNodes()"
            title="Duplicate selected node(s)"
          >
            <app-icon name="copy" [size]="14" />
          </button>
          <button
            type="button"
            class="fp-btn fp-btn-sm"
            [disabled]="selectedNodeIds().length < 1"
            (click)="groupSelectedNodes()"
            title="Group selected nodes"
          >
            <app-icon name="group" [size]="14" />
            <span class="d-none d-xxl-inline">Group</span>
          </button>

          <div class="fp-vsep"></div>

          <!-- ELK Auto-Layout -->
          <button
            type="button"
            class="fp-btn fp-btn-sm fp-btn-soft"
            [disabled]="layingOut()"
            (click)="runAutoLayout('RIGHT')"
            title="Automatic ELK.js Left-to-Right Graph Layout"
          >
            <app-icon name="wand-sparkles" [size]="14" />
            <span>Auto-Layout (LR)</span>
          </button>
          <button
            type="button"
            class="fp-btn fp-btn-sm"
            [disabled]="layingOut()"
            (click)="runAutoLayout('DOWN')"
            title="Automatic ELK.js Top-to-Bottom Graph Layout"
          >
            <span>TB</span>
          </button>

          <!-- Zoom Controls -->
          <button type="button" class="fp-btn fp-btn-sm" (click)="adjustZoom(-0.12)" title="Zoom Out">
            <app-icon name="zoom-out" [size]="14" />
          </button>
          <span class="px-1 fw-semibold" style="font-size: 12px; min-width: 44px; text-align: center">
            {{ Math.round(zoom() * 100) }}%
          </span>
          <button type="button" class="fp-btn fp-btn-sm" (click)="adjustZoom(0.12)" title="Zoom In">
            <app-icon name="zoom-in" [size]="14" />
          </button>
          <button type="button" class="fp-btn fp-btn-sm" (click)="resetViewport()" title="Reset Pan & Zoom">
            <app-icon name="maximize-2" [size]="14" />
          </button>

          <div class="fp-vsep"></div>

          <!-- Save & Diagram Exports -->
          <button type="button" class="fp-btn fp-btn-sm" (click)="exportDiagramSvg()" title="Export SVG Diagram">
            <app-icon name="image" [size]="14" />
            <span>SVG</span>
          </button>
          <button type="button" class="fp-btn fp-btn-sm" (click)="exportDiagramPng()" title="Export PNG Diagram">
            <app-icon name="camera" [size]="14" />
            <span>PNG</span>
          </button>
          <button type="button" class="fp-btn fp-btn-sm fp-btn-primary" (click)="persistWorkspace(true)">
            <app-icon name="save" [size]="14" />
            <span>Save</span>
          </button>
        </div>
      </div>

      <!-- Main Canvas + Properties Inspector Split -->
      <div class="fp-ws-body">
        <div
          class="fp-canvas-container fp-card"
          #canvasWrapper
          (contextmenu)="onCanvasContextMenu($event)"
        >
          <!-- Contextual Status Banner inside Canvas -->
          @if (connectingSourceId()) {
            <div class="fp-canvas-hint">
              <span>Connecting from <strong>{{ nodeLabel(connectingSourceId()!) }}</strong> ({{ newEdgeType }}) — click target node or press Esc</span>
              <button type="button" class="fp-btn fp-btn-sm" (click)="connectingSourceId.set(null)">Cancel</button>
            </div>
          }

          <svg
            #diagramSvg
            class="fp-svg-canvas"
            (mousedown)="onSvgMouseDown($event)"
            (mousemove)="onSvgMouseMove($event)"
            (mouseup)="onSvgMouseUp()"
            (wheel)="onSvgWheel($event)"
          >
            <defs>
              <pattern id="fp-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="1" fill="#E3DADA" />
              </pattern>
              <marker id="arrow-seq" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#4F0606" />
              </marker>
              <marker id="arrow-cond" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#D18B28" />
              </marker>
              <marker id="arrow-block" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#C74747" />
              </marker>
              <marker id="arrow-info" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#4776A8" />
              </marker>
              <marker id="arrow-parent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#756B6B" />
              </marker>
            </defs>

            <rect width="100%" height="100%" fill="url(#fp-grid)" class="fp-svg-bg" />

            <g [attr.transform]="'translate(' + panX() + ',' + panY() + ') scale(' + zoom() + ')'">
              <!-- Visual Groups -->
              @for (grp of groups(); track grp.id) {
                <g class="fp-group-node" (mousedown)="onGroupClick($event, grp)">
                  <rect
                    [attr.x]="grp.x"
                    [attr.y]="grp.y"
                    [attr.width]="grp.width"
                    [attr.height]="grp.height"
                    rx="12"
                    fill="rgba(79, 6, 6, 0.025)"
                    [attr.stroke]="selectedGroupId() === grp.id ? '#4F0606' : '#D6CCCC'"
                    stroke-dasharray="6 4"
                    stroke-width="1.5"
                  />
                  <rect
                    [attr.x]="grp.x + 10"
                    [attr.y]="grp.y - 11"
                    [attr.width]="Math.max(90, grp.label.length * 7.2 + 18)"
                    height="22"
                    rx="6"
                    fill="#FFFFFF"
                    stroke="#E9E2E2"
                  />
                  <text
                    [attr.x]="grp.x + 19"
                    [attr.y]="grp.y + 4"
                    font-size="11.5"
                    font-weight="600"
                    fill="#4F0606"
                  >
                    {{ grp.label }}
                  </text>
                </g>
              }

              <!-- Edges / Connections -->
              @for (edge of edges(); track edge.id) {
                @if (edgeGeometry(edge); as geo) {
                  <g
                    class="fp-edge-group"
                    (mousedown)="onEdgeClick($event, edge)"
                    style="cursor: pointer"
                  >
                    <!-- Invisible wider hit path -->
                    <path [attr.d]="geo.path" fill="none" stroke="transparent" stroke-width="14" />
                    <path
                      [attr.d]="geo.path"
                      fill="none"
                      [attr.stroke]="selectedEdgeId() === edge.id ? '#4F0606' : edgeColor(edge.type)"
                      [attr.stroke-width]="selectedEdgeId() === edge.id ? 2.8 : edgeWidth(edge.type)"
                      [attr.stroke-dasharray]="edgeDash(edge.type)"
                      [attr.marker-end]="edgeMarker(edge.type)"
                    />
                    <g [attr.transform]="'translate(' + geo.midX + ',' + geo.midY + ')'">
                      <rect
                        x="-42"
                        y="-10"
                        width="84"
                        height="19"
                        rx="9"
                        fill="#FFFFFF"
                        [attr.stroke]="selectedEdgeId() === edge.id ? '#4F0606' : '#E9E2E2'"
                      />
                      <text
                        x="0"
                        y="3"
                        text-anchor="middle"
                        font-size="9.5"
                        font-weight="600"
                        [attr.fill]="edgeColor(edge.type)"
                      >
                        {{ (edge.label || edge.type).slice(0, 14) }}
                      </text>
                    </g>
                  </g>
                }
              }

              <!-- Text Annotations -->
              @for (note of annotations(); track note.id) {
                <g
                  [attr.transform]="'translate(' + note.x + ',' + note.y + ')'"
                  (mousedown)="onAnnotationMouseDown($event, note)"
                  style="cursor: move"
                >
                  <rect
                    x="0"
                    y="0"
                    [attr.width]="Math.max(180, note.text.length * 6.4 + 24)"
                    height="32"
                    rx="7"
                    fill="#FFFDF7"
                    stroke="#E8D8B5"
                  />
                  <text x="11" y="20" font-size="11.5" fill="#5C481D">{{ note.text }}</text>
                </g>
              }

              <!-- Nodes -->
              @for (node of nodes(); track node.id) {
                <g
                  class="fp-svg-node"
                  [attr.transform]="'translate(' + node.x + ',' + node.y + ')'"
                  (mousedown)="onNodeMouseDown($event, node)"
                >
                  @if (node.type === 'decision') {
                    <!-- Diamond Accent Frame for Decision -->
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="node.width"
                      [attr.height]="node.height"
                      rx="10"
                      fill="#FFFFFF"
                      [attr.stroke]="isNodeSelected(node.id) ? '#4F0606' : '#D18B28'"
                      [attr.stroke-width]="isNodeSelected(node.id) ? 2.5 : 1.6"
                    />
                  } @else if (node.type === 'milestone') {
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="node.width"
                      [attr.height]="node.height"
                      rx="10"
                      fill="#F6FBF8"
                      [attr.stroke]="isNodeSelected(node.id) ? '#4F0606' : '#26845B'"
                      [attr.stroke-width]="isNodeSelected(node.id) ? 2.5 : 1.6"
                    />
                  } @else {
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="node.width"
                      [attr.height]="node.height"
                      rx="10"
                      fill="#FFFFFF"
                      [attr.stroke]="isNodeSelected(node.id) ? '#4F0606' : isCriticalNode(node.entityId) ? '#C74747' : '#E9E2E2'"
                      [attr.stroke-width]="isNodeSelected(node.id) ? 2.5 : isCriticalNode(node.entityId) ? 1.8 : 1.2"
                    />
                  }

                  <!-- Left Brand / Type Accent Strip -->
                  <rect
                    x="0"
                    y="0"
                    width="6"
                    [attr.height]="node.height"
                    rx="3"
                    [attr.fill]="nodeAccentColor(node)"
                  />

                  <!-- Type Pill & Critical Indicator -->
                  <text
                    x="14"
                    y="19"
                    font-size="9.5"
                    font-weight="700"
                    letter-spacing="0.4"
                    [attr.fill]="nodeAccentColor(node)"
                  >
                    {{ node.type.toUpperCase() }}{{ isCriticalNode(node.entityId) ? ' • CRITICAL' : '' }}
                  </text>

                  @if (node.completionPercentage !== undefined && (node.type === 'task' || node.type === 'milestone')) {
                    <text
                      [attr.x]="node.width - 12"
                      y="19"
                      text-anchor="end"
                      font-size="10"
                      font-weight="600"
                      fill="#756B6B"
                    >
                      {{ node.completionPercentage }}%
                    </text>
                  }

                  <!-- Primary Node Title -->
                  <text x="14" y="39" font-size="12.5" font-weight="600" fill="#292424">
                    {{ truncateLabel(node.label, 25) }}
                  </text>

                  <!-- Sub-metadata Line -->
                  @if (node.height >= 72) {
                    <text x="14" y="57" font-size="10.5" fill="#756B6B">
                      {{ nodeSubtitle(node) }}
                    </text>
                  }

                  <!-- Progress Track on Tasks -->
                  @if (node.type === 'task') {
                    <rect
                      x="14"
                      [attr.y]="node.height - 12"
                      [attr.width]="node.width - 26"
                      height="4"
                      rx="2"
                      fill="#F0EBEB"
                    />
                    <rect
                      x="14"
                      [attr.y]="node.height - 12"
                      [attr.width]="((node.width - 26) * (node.completionPercentage || 0)) / 100"
                      height="4"
                      rx="2"
                      [attr.fill]="(node.completionPercentage || 0) === 100 ? '#26845B' : '#4F0606'"
                    />
                  }

                  <!-- Quick Connect Output Port -->
                  <circle
                    [attr.cx]="node.width"
                    [attr.cy]="node.height / 2"
                    r="5.5"
                    fill="#FFFFFF"
                    stroke="#4F0606"
                    stroke-width="1.6"
                    style="cursor: crosshair"
                    (mousedown)="startQuickConnect($event, node.id)"
                  />
                </g>
              }

              <!-- Marquee Multi-Select Box -->
              @if (marqueeBox(); as box) {
                <rect
                  [attr.x]="box.x"
                  [attr.y]="box.y"
                  [attr.width]="box.w"
                  [attr.height]="box.h"
                  fill="rgba(79, 6, 6, 0.06)"
                  stroke="#4F0606"
                  stroke-dasharray="4 3"
                />
              }
            </g>
          </svg>

          <!-- Minimap Overlay -->
          <div class="fp-minimap" title="Workspace Minimap">
            <svg viewBox="0 0 1600 1000" width="148" height="92">
              <rect width="1600" height="1000" fill="#FFFFFF" />
              @for (g of groups(); track g.id) {
                <rect [attr.x]="g.x" [attr.y]="g.y" [attr.width]="g.width" [attr.height]="g.height" fill="rgba(79,6,6,0.05)" stroke="#D6CCCC" stroke-width="6" />
              }
              @for (n of nodes(); track n.id) {
                <rect
                  [attr.x]="n.x"
                  [attr.y]="n.y"
                  [attr.width]="n.width"
                  [attr.height]="n.height"
                  rx="14"
                  [attr.fill]="isNodeSelected(n.id) ? '#4F0606' : '#8F8282'"
                />
              }
            </svg>
            <div class="fp-minimap-caption">
              <span>{{ nodes().length }} nodes • {{ edges().length }} links</span>
            </div>
          </div>

          <!-- Context Menu -->
          @if (contextMenu(); as menu) {
            <div
              class="fp-ctx-menu"
              [style.left.px]="menu.x"
              [style.top.px]="menu.y"
              (click)="$event.stopPropagation()"
            >
              <button type="button" class="fp-dropdown-item" (click)="spawnNodeAt(menu.worldX, menu.worldY); contextMenu.set(null)">
                <app-icon name="plus" [size]="14" />
                <span>Add {{ newNodeType }} Here</span>
              </button>
              <button
                type="button"
                class="fp-dropdown-item"
                [disabled]="selectedNodeIds().length === 0"
                (click)="duplicateSelectedNodes(); contextMenu.set(null)"
              >
                <app-icon name="copy" [size]="14" />
                <span>Duplicate Selected</span>
              </button>
              <button
                type="button"
                class="fp-dropdown-item"
                [disabled]="selectedNodeIds().length === 0"
                (click)="groupSelectedNodes(); contextMenu.set(null)"
              >
                <app-icon name="group" [size]="14" />
                <span>Group Selected</span>
              </button>
              <button type="button" class="fp-dropdown-item" (click)="runAutoLayout('RIGHT'); contextMenu.set(null)">
                <app-icon name="wand-sparkles" [size]="14" />
                <span>Auto-Layout Diagram</span>
              </button>
              <div class="fp-dropdown-sep"></div>
              <button
                type="button"
                class="fp-dropdown-item"
                style="color: var(--fp-danger)"
                [disabled]="selectedNodeIds().length === 0 && !selectedEdgeId()"
                (click)="deleteSelectedElements(); contextMenu.set(null)"
              >
                <app-icon name="trash-2" [size]="14" />
                <span>Delete Selected</span>
              </button>
            </div>
          }
        </div>

        <!-- Dynamic Properties Inspector Panel -->
        <aside class="fp-inspector fp-card">
          <div class="fp-card-header">
            <h2 class="fp-section-title">Properties Inspector</h2>
            @if (selectedNodeIds().length > 1) {
              <span class="fp-badge fp-badge-primary">{{ selectedNodeIds().length }} selected</span>
            }
          </div>

          <div class="fp-card-body fp-inspector-scroll">
            @if (primarySelectedNode(); as node) {
              <div class="d-flex flex-column gap-2">
                <div>
                  <label class="fp-label">Node Label / Name</label>
                  <input
                    type="text"
                    class="fp-input"
                    [ngModel]="node.label"
                    (ngModelChange)="updateSelectedNode({ label: $event })"
                  />
                </div>

                <div class="row g-2">
                  <div class="col-7">
                    <label class="fp-label">Node Type</label>
                    <select
                      class="fp-select"
                      [ngModel]="node.type"
                      (ngModelChange)="changeSelectedNodeType($event)"
                    >
                      @for (nt of nodeTypes; track nt.value) {
                        <option [value]="nt.value">{{ nt.label }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-5">
                    <label class="fp-label">Accent Colour</label>
                    <input
                      type="color"
                      class="fp-input p-1"
                      style="height: 35px"
                      [ngModel]="node.color === '#FFFFFF' ? '#4F0606' : node.color"
                      (ngModelChange)="updateSelectedNode({ color: $event })"
                    />
                  </div>
                </div>

                @if (node.type === 'task' || node.type === 'activity' || node.type === 'milestone') {
                  <div class="row g-2">
                    <div class="col-6">
                      <label class="fp-label">Status</label>
                      <select
                        class="fp-select"
                        [ngModel]="node.status || 'todo'"
                        (ngModelChange)="updateSelectedNode({ status: $event, completionPercentage: $event === 'completed' ? 100 : node.completionPercentage })"
                      >
                        <option value="todo">To Do</option>
                        <option value="in-progress">In Progress</option>
                        <option value="review">Review</option>
                        <option value="blocked">Blocked</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                    <div class="col-6">
                      <label class="fp-label">Priority</label>
                      <select
                        class="fp-select"
                        [ngModel]="node.priority || 'medium'"
                        (ngModelChange)="updateSelectedNode({ priority: $event })"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>
                  </div>
                }

                @if (node.type === 'task') {
                  <div class="row g-2">
                    <div class="col-6">
                      <label class="fp-label">Start Date</label>
                      <input
                        type="date"
                        class="fp-input"
                        [ngModel]="node.startDate"
                        (ngModelChange)="updateSelectedNode({ startDate: $event })"
                      />
                    </div>
                    <div class="col-6">
                      <label class="fp-label">Due Date</label>
                      <input
                        type="date"
                        class="fp-input"
                        [ngModel]="node.dueDate"
                        (ngModelChange)="updateSelectedNode({ dueDate: $event })"
                      />
                    </div>
                    <div class="col-5">
                      <label class="fp-label">Duration (d)</label>
                      <input
                        type="number"
                        min="1"
                        class="fp-input"
                        [ngModel]="node.durationDays || 5"
                        (ngModelChange)="updateSelectedNode({ durationDays: +$event })"
                      />
                    </div>
                    <div class="col-7">
                      <label class="fp-label">Assigned Resource</label>
                      <select
                        class="fp-select"
                        [ngModel]="node.assignedResourceId || ''"
                        (ngModelChange)="updateSelectedNode({ assignedResourceId: $event })"
                      >
                        <option value="">Unassigned</option>
                        @for (r of activeProject()!.resources; track r.id) {
                          <option [value]="r.id">{{ r.name }}</option>
                        }
                      </select>
                    </div>
                    <div class="col-12">
                      <label class="fp-label">Completion ({{ node.completionPercentage || 0 }}%)</label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        class="w-100"
                        [ngModel]="node.completionPercentage || 0"
                        (ngModelChange)="updateSelectedNode({ completionPercentage: +$event })"
                      />
                    </div>
                  </div>
                } @else if (node.type === 'milestone' || node.type === 'deliverable') {
                  <div>
                    <label class="fp-label">Target / Due Date</label>
                    <input
                      type="date"
                      class="fp-input"
                      [ngModel]="node.dueDate"
                      (ngModelChange)="updateSelectedNode({ dueDate: $event })"
                    />
                  </div>
                }

                <div>
                  <label class="fp-label">Description</label>
                  <textarea
                    class="fp-textarea"
                    style="min-height: 58px"
                    [ngModel]="node.description"
                    (ngModelChange)="updateSelectedNode({ description: $event })"
                  ></textarea>
                </div>

                <div>
                  <label class="fp-label">Planning Notes</label>
                  <textarea
                    class="fp-textarea"
                    style="min-height: 54px"
                    [ngModel]="node.notes"
                    (ngModelChange)="updateSelectedNode({ notes: $event })"
                    placeholder="Assumptions, acceptance notes..."
                  ></textarea>
                </div>

                <!-- Connected Dependencies List -->
                <div class="pt-2" style="border-top: 1px solid var(--fp-border)">
                  <div class="d-flex align-items-center justify-content-between mb-1">
                    <label class="fp-label m-0">Connected Links ({{ nodeEdges().length }})</label>
                    <button
                      type="button"
                      class="fp-btn fp-btn-sm fp-btn-soft"
                      (click)="connectingSourceId.set(node.id); activeTool.set('connect')"
                    >
                      + Connect
                    </button>
                  </div>
                  <div class="d-flex flex-column gap-1">
                    @for (ed of nodeEdges(); track ed.id) {
                      <div class="d-flex align-items-center justify-content-between p-1 px-2 rounded" style="border: 1px solid var(--fp-border); font-size: 11.5px">
                        <span class="text-truncate">
                          {{ ed.sourceNodeId === node.id ? '→ ' + nodeLabel(ed.targetNodeId) : '← ' + nodeLabel(ed.sourceNodeId) }}
                          <em style="color: var(--fp-text-secondary)">({{ ed.type }})</em>
                        </span>
                        <button type="button" class="fp-btn fp-btn-sm" style="padding: 1px 5px" (click)="removeEdge(ed.id)" title="Disconnect">
                          ×
                        </button>
                      </div>
                    }
                  </div>
                </div>

                <div class="d-flex gap-2 pt-2">
                  <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="duplicateSelectedNodes()">
                    Duplicate
                  </button>
                  <button type="button" class="fp-btn fp-btn-sm fp-btn-danger flex-grow-1" (click)="deleteSelectedElements()">
                    Delete Node
                  </button>
                </div>
              </div>
            } @else if (selectedEdge()) {
              @if (selectedEdge(); as edge) {
                <div class="d-flex flex-column gap-3">
                  <div>
                    <span class="fp-badge fp-badge-primary mb-2">Connection Relationship</span>
                    <div style="font-size: 13px" class="fw-semibold">
                      {{ nodeLabel(edge.sourceNodeId) }} → {{ nodeLabel(edge.targetNodeId) }}
                    </div>
                  </div>
                  <div>
                    <label class="fp-label">Relationship Type</label>
                    <select
                      class="fp-select"
                      [ngModel]="edge.type"
                      (ngModelChange)="updateSelectedEdge({ type: $event })"
                    >
                      <option value="sequential">Sequential Dependency</option>
                      <option value="conditional">Conditional Dependency</option>
                      <option value="blocking">Blocking Dependency</option>
                      <option value="informational">Informational Relationship</option>
                      <option value="parent-child">Parent-Child Relationship</option>
                    </select>
                  </div>
                  <div>
                    <label class="fp-label">Condition / Connector Label</label>
                    <input
                      type="text"
                      class="fp-input"
                      [ngModel]="edge.label || ''"
                      (ngModelChange)="updateSelectedEdge({ label: $event })"
                      placeholder="e.g., Gate Approved"
                    />
                  </div>
                  <button type="button" class="fp-btn fp-btn-danger" (click)="removeEdge(edge.id)">
                    <app-icon name="unlink" [size]="14" />
                    <span>Disconnect Nodes</span>
                  </button>
                </div>
              }
            } @else if (selectedGroup()) {
              @if (selectedGroup(); as grp) {
                <div class="d-flex flex-column gap-3">
                  <div>
                    <label class="fp-label">Group Label</label>
                    <input
                      type="text"
                      class="fp-input"
                      [ngModel]="grp.label"
                      (ngModelChange)="updateSelectedGroup({ label: $event })"
                    />
                  </div>
                  <button type="button" class="fp-btn fp-btn-danger" (click)="removeGroup(grp.id)">
                    Ungroup Container
                  </button>
                </div>
              }
            } @else {
              <div class="fp-empty-state py-4">
                <div class="fp-empty-icon">
                  <app-icon name="mouse-pointer-click" [size]="20" />
                </div>
                <div class="fw-semibold" style="font-size: 13.5px">Select a Node or Connection</div>
                <p style="font-size: 12px; color: var(--fp-text-secondary); margin: 0">
                  Click any element to inspect and edit its structured attributes, drag the right circular port on any node to create a dependency, or Shift+drag to select multiple nodes.
                </p>
                <div class="w-100 text-start pt-3 mt-2" style="border-top: 1px solid var(--fp-border); font-size: 11.5px; color: var(--fp-text-secondary)">
                  <div class="fw-semibold mb-1" style="color: var(--fp-text-primary)">Connection Legend</div>
                  <div>• <span style="color: #4F0606">━━▶</span> Sequential dependency</div>
                  <div>• <span style="color: #D18B28">╌╌▶</span> Conditional dependency</div>
                  <div>• <span style="color: #C74747">━━▶</span> Blocking dependency</div>
                  <div>• <span style="color: #4776A8">┈┈▶</span> Informational relationship</div>
                  <div>• <span style="color: #756B6B">━━▶</span> Parent-child relationship</div>
                </div>
              </div>
            }
          </div>
        </aside>
      </div>
    }
  `,
  styles: [
    `
      .fp-ws-toolbar {
        padding: 8px 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .fp-tool-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 9px;
        font-size: 12px;
        font-weight: 500;
        border: 1px solid transparent;
        border-radius: 7px;
        background: transparent;
        color: var(--fp-text-secondary);
        cursor: pointer;
      }
      .fp-tool-btn:hover {
        background: var(--fp-bg-hover);
        color: var(--fp-primary);
      }
      .fp-tool-btn.active {
        background: var(--fp-primary-soft);
        border-color: var(--fp-primary-border);
        color: var(--fp-primary);
        font-weight: 600;
      }
      .fp-vsep {
        width: 1px;
        height: 22px;
        background: var(--fp-border);
        margin: 0 3px;
      }
      .fp-ws-body {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 320px;
        gap: 12px;
        height: calc(100vh - 170px);
        min-height: 540px;
      }
      @media (max-width: 992px) {
        .fp-ws-body {
          grid-template-columns: 1fr;
          height: auto;
          min-height: 0;
        }
        .fp-ws-toolbar {
          gap: 6px;
        }
        .fp-tool-btn span {
          display: none;
        }
        .fp-canvas-container {
          height: 500px;
        }
      }
      .fp-canvas-container {
        position: relative;
        overflow: hidden;
        background: #FFFFFF;
      }
      .fp-svg-canvas {
        width: 100%;
        height: 100%;
        display: block;
        user-select: none;
      }
      .fp-svg-node {
        cursor: grab;
      }
      .fp-svg-node:active {
        cursor: grabbing;
      }
      .fp-canvas-hint {
        position: absolute;
        top: 12px;
        left: 50%;
        transform: translateX(-50%);
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-primary);
        border-radius: 999px;
        padding: 5px 14px;
        font-size: 12px;
        box-shadow: var(--fp-shadow-sm);
        display: flex;
        align-items: center;
        gap: 10px;
        z-index: 15;
      }
      .fp-minimap {
        position: absolute;
        left: 12px;
        bottom: 12px;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: 8px;
        overflow: hidden;
        box-shadow: var(--fp-shadow-sm);
        pointer-events: none;
      }
      .fp-minimap-caption {
        padding: 3px 8px;
        font-size: 10px;
        color: var(--fp-text-secondary);
        border-top: 1px solid var(--fp-border);
        background: var(--fp-bg-secondary);
      }
      .fp-ctx-menu {
        position: absolute;
        width: 205px;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: 9px;
        box-shadow: var(--fp-shadow-md);
        padding: 5px;
        z-index: 25;
      }
      .fp-inspector {
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .fp-inspector-scroll {
        flex: 1;
        overflow-y: auto;
      }
    `,
  ],
})
export class VisualWorkspaceComponent {
  readonly state = inject(ProjectStateService);
  private readonly elkLayout = inject(ElkLayoutService);
  private readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);

  @ViewChild('diagramSvg') diagramSvgRef?: ElementRef<SVGSVGElement>;
  @ViewChild('canvasWrapper') canvasWrapperRef?: ElementRef<HTMLDivElement>;

  readonly Math = Math;
  readonly activeProject = this.state.activeProject;

  readonly tools: { id: CanvasTool; shortLabel: string; label: string; icon: string }[] = [
    { id: 'select', shortLabel: 'Select', label: 'Selection & Multi-select Tool', icon: 'mouse-pointer' },
    { id: 'pan', shortLabel: 'Pan', label: 'Pan Canvas Tool', icon: 'hand' },
    { id: 'add-node', shortLabel: 'Node', label: 'Click Canvas to Place Node', icon: 'square-plus' },
    { id: 'connect', shortLabel: 'Connect', label: 'Connect Two Nodes', icon: 'git-commit-horizontal' },
    { id: 'annotate', shortLabel: 'Note', label: 'Text Annotation Tool', icon: 'sticky-note' },
    { id: 'group', shortLabel: 'Group', label: 'Group Selected Nodes', icon: 'group' },
    { id: 'delete', shortLabel: 'Delete', label: 'Delete Element Tool', icon: 'eraser' },
  ];

  readonly nodeTypes: { value: DiagramNodeType; label: string }[] = [
    { value: 'task', label: 'Task' },
    { value: 'phase', label: 'Phase' },
    { value: 'activity', label: 'Activity' },
    { value: 'milestone', label: 'Milestone' },
    { value: 'decision', label: 'Decision' },
    { value: 'risk', label: 'Risk' },
    { value: 'deliverable', label: 'Deliverable' },
    { value: 'project', label: 'Project Root' },
    { value: 'start', label: 'Start' },
    { value: 'end', label: 'End' },
  ];

  readonly activeTool = signal<CanvasTool>('select');
  newNodeType: DiagramNodeType = 'task';
  newEdgeType: DependencyType = 'sequential';

  // Local reactive canvas state synced with activeProject().workspace
  readonly nodes = signal<VisualNode[]>([]);
  readonly edges = signal<VisualEdge[]>([]);
  readonly groups = signal<VisualGroup[]>([]);
  readonly annotations = signal<VisualAnnotation[]>([]);
  readonly zoom = signal<number>(1);
  readonly panX = signal<number>(40);
  readonly panY = signal<number>(40);

  readonly selectedNodeIds = signal<string[]>([]);
  readonly selectedEdgeId = signal<string | null>(null);
  readonly selectedGroupId = signal<string | null>(null);
  readonly connectingSourceId = signal<string | null>(null);
  readonly layingOut = signal<boolean>(false);
  readonly marqueeBox = signal<{ x: number; y: number; w: number; h: number } | null>(null);
  readonly contextMenu = signal<{ x: number; y: number; worldX: number; worldY: number } | null>(null);

  private loadedProjectSignature = '';
  private dragMode: 'none' | 'pan' | 'nodes' | 'annotation' | 'marquee' = 'none';
  private dragStartClient = { x: 0, y: 0 };
  private dragStartWorld = { x: 0, y: 0 };
  private initialNodePositions = new Map<string, { x: number; y: number }>();
  private draggingAnnotationId: string | null = null;
  private initialAnnotationPos = { x: 0, y: 0 };
  private didMoveDuringDrag = false;

  readonly criticalSet = computed<Set<string>>(() => {
    const p = this.activeProject();
    if (!p) return new Set<string>();
    const cpm = calculateCriticalPath(p);
    return new Set(cpm.criticalNodeIds);
  });

  readonly primarySelectedNode = computed<VisualNode | null>(() => {
    const ids = this.selectedNodeIds();
    if (ids.length === 0) return null;
    return this.nodes().find((n) => n.id === ids[0]) ?? null;
  });

  readonly selectedEdge = computed<VisualEdge | null>(() => {
    const id = this.selectedEdgeId();
    if (!id) return null;
    return this.edges().find((e) => e.id === id) ?? null;
  });

  readonly selectedGroup = computed<VisualGroup | null>(() => {
    const id = this.selectedGroupId();
    if (!id) return null;
    return this.groups().find((g) => g.id === id) ?? null;
  });

  readonly nodeEdges = computed<VisualEdge[]>(() => {
    const node = this.primarySelectedNode();
    if (!node) return [];
    return this.edges().filter(
      (e) => e.sourceNodeId === node.id || e.targetNodeId === node.id
    );
  });

  constructor() {
    effect(
      () => {
        const proj = this.activeProject();
        if (!proj) {
          this.nodes.set([]);
          this.edges.set([]);
          this.groups.set([]);
          this.annotations.set([]);
          return;
        }
        const sig = `${proj.id}:${proj.updatedAt}`;
        if (sig !== this.loadedProjectSignature) {
          this.loadedProjectSignature = sig;
          const ws = proj.workspace;
          this.nodes.set(ws.nodes.map((n) => ({ ...n })));
          this.edges.set(ws.edges.map((e) => ({ ...e })));
          this.groups.set(ws.groups.map((g) => ({ ...g })));
          this.annotations.set(ws.annotations.map((a) => ({ ...a })));
          this.zoom.set(ws.zoom || 1);
          this.panX.set(ws.panX ?? 40);
          this.panY.set(ws.panY ?? 40);
        }
      },
      { allowSignalWrites: true }
    );
  }

  setTool(tool: CanvasTool): void {
    if (tool === 'group' && this.selectedNodeIds().length > 0) {
      this.groupSelectedNodes();
      return;
    }
    this.activeTool.set(tool);
    if (tool !== 'connect') {
      this.connectingSourceId.set(null);
    }
  }

  isNodeSelected(nodeId: string): boolean {
    return this.selectedNodeIds().includes(nodeId);
  }

  isCriticalNode(entityId?: string): boolean {
    return Boolean(entityId && this.criticalSet().has(entityId));
  }

  nodeLabel(nodeId: string): string {
    return this.nodes().find((n) => n.id === nodeId)?.label ?? nodeId;
  }

  truncateLabel(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  nodeSubtitle(node: VisualNode): string {
    if (node.type === 'task') {
      return `${node.status || 'todo'} • ${node.durationDays || 1}d • Due ${node.dueDate || '—'}`;
    }
    if (node.type === 'milestone') {
      return `Target: ${node.dueDate || '—'}`;
    }
    return this.truncateLabel(node.description || node.notes || 'Structured element', 28);
  }

  nodeAccentColor(node: VisualNode): string {
    if (node.color && node.color !== '#FFFFFF') return node.color;
    const dims = nodeDimensionsForType(node.type);
    return dims.color === '#FFFFFF' ? '#4F0606' : dims.color;
  }

  edgeGeometry(edge: VisualEdge): { path: string; midX: number; midY: number } | null {
    const src = this.nodes().find((n) => n.id === edge.sourceNodeId);
    const tgt = this.nodes().find((n) => n.id === edge.targetNodeId);
    if (!src || !tgt) return null;

    const x1 = src.x + src.width;
    const y1 = src.y + src.height / 2;
    const x2 = tgt.x;
    const y2 = tgt.y + tgt.height / 2;
    const dx = Math.max(55, Math.abs(x2 - x1) * 0.45);
    const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

    return {
      path,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
    };
  }

  edgeColor(type: DependencyType): string {
    switch (type) {
      case 'sequential':
        return '#4F0606';
      case 'conditional':
        return '#D18B28';
      case 'blocking':
        return '#C74747';
      case 'informational':
        return '#4776A8';
      case 'parent-child':
        return '#756B6B';
      default: {
        const exhaustive: never = type;
        return exhaustive;
      }
    }
  }

  edgeWidth(type: DependencyType): number {
    return type === 'blocking' ? 2.4 : 1.7;
  }

  edgeDash(type: DependencyType): string {
    if (type === 'conditional') return '6 4';
    if (type === 'informational') return '3 4';
    return 'none';
  }

  edgeMarker(type: DependencyType): string {
    switch (type) {
      case 'sequential':
        return 'url(#arrow-seq)';
      case 'conditional':
        return 'url(#arrow-cond)';
      case 'blocking':
        return 'url(#arrow-block)';
      case 'informational':
        return 'url(#arrow-info)';
      case 'parent-child':
        return 'url(#arrow-parent)';
      default: {
        const exhaustive: never = type;
        return exhaustive;
      }
    }
  }

  private clientToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const svg = this.diagramSvgRef?.nativeElement;
    if (!svg) return { x: 100, y: 100 };
    const rect = svg.getBoundingClientRect();
    return {
      x: Math.round((clientX - rect.left - this.panX()) / this.zoom()),
      y: Math.round((clientY - rect.top - this.panY()) / this.zoom()),
    };
  }

  onSvgMouseDown(event: MouseEvent): void {
    this.contextMenu.set(null);
    if (event.button === 2) return;

    const isBg = (event.target as Element).classList.contains('fp-svg-bg');
    if (!isBg) return;

    const world = this.clientToWorld(event.clientX, event.clientY);

    if (this.activeTool() === 'add-node') {
      this.spawnNodeAt(world.x - 95, world.y - 40);
      return;
    }

    if (this.activeTool() === 'annotate') {
      const note: VisualAnnotation = {
        id: uuidv4(),
        text: 'Double-check schedule assumption here',
        x: world.x,
        y: world.y,
      };
      this.annotations.update((list) => [...list, note]);
      void this.persistWorkspace();
      this.activeTool.set('select');
      return;
    }

    if (this.activeTool() === 'pan' || event.button === 1) {
      this.dragMode = 'pan';
      this.dragStartClient = { x: event.clientX - this.panX(), y: event.clientY - this.panY() };
      return;
    }

    if (event.shiftKey) {
      this.dragMode = 'marquee';
      this.dragStartWorld = world;
      this.marqueeBox.set({ x: world.x, y: world.y, w: 0, h: 0 });
      return;
    }

    // Default background drag pans smoothly & clears selection
    this.selectedNodeIds.set([]);
    this.selectedEdgeId.set(null);
    this.selectedGroupId.set(null);
    this.dragMode = 'pan';
    this.dragStartClient = { x: event.clientX - this.panX(), y: event.clientY - this.panY() };
  }

  onNodeMouseDown(event: MouseEvent, node: VisualNode): void {
    event.stopPropagation();
    this.contextMenu.set(null);
    if (event.button === 2) {
      if (!this.isNodeSelected(node.id)) {
        this.selectedNodeIds.set([node.id]);
      }
      return;
    }

    const tool = this.activeTool();
    if (tool === 'delete') {
      this.selectedNodeIds.set([node.id]);
      this.deleteSelectedElements();
      return;
    }

    if (tool === 'connect' || this.connectingSourceId()) {
      const srcId = this.connectingSourceId();
      if (!srcId) {
        this.connectingSourceId.set(node.id);
      } else if (srcId !== node.id) {
        this.createConnection(srcId, node.id);
        this.connectingSourceId.set(null);
      }
      return;
    }

    // Selection & Multi-select
    this.selectedEdgeId.set(null);
    this.selectedGroupId.set(null);
    if (event.shiftKey) {
      this.selectedNodeIds.update((curr) =>
        curr.includes(node.id) ? curr.filter((id) => id !== node.id) : [...curr, node.id]
      );
    } else if (!this.isNodeSelected(node.id)) {
      this.selectedNodeIds.set([node.id]);
    }

    // Prepare drag for all selected nodes
    this.dragMode = 'nodes';
    this.didMoveDuringDrag = false;
    this.dragStartWorld = this.clientToWorld(event.clientX, event.clientY);
    this.initialNodePositions.clear();
    const selSet = new Set(this.selectedNodeIds());
    for (const n of this.nodes()) {
      if (selSet.has(n.id)) {
        this.initialNodePositions.set(n.id, { x: n.x, y: n.y });
      }
    }
  }

  startQuickConnect(event: MouseEvent, sourceId: string): void {
    event.stopPropagation();
    this.connectingSourceId.set(sourceId);
    this.activeTool.set('connect');
  }

  onEdgeClick(event: MouseEvent, edge: VisualEdge): void {
    event.stopPropagation();
    if (this.activeTool() === 'delete') {
      this.removeEdge(edge.id);
      return;
    }
    this.selectedNodeIds.set([]);
    this.selectedGroupId.set(null);
    this.selectedEdgeId.set(edge.id);
  }

  onGroupClick(event: MouseEvent, grp: VisualGroup): void {
    event.stopPropagation();
    if (this.activeTool() === 'delete') {
      this.removeGroup(grp.id);
      return;
    }
    this.selectedNodeIds.set([]);
    this.selectedEdgeId.set(null);
    this.selectedGroupId.set(grp.id);
  }

  onAnnotationMouseDown(event: MouseEvent, note: VisualAnnotation): void {
    event.stopPropagation();
    if (this.activeTool() === 'delete') {
      this.annotations.update((list) => list.filter((a) => a.id !== note.id));
      void this.persistWorkspace();
      return;
    }
    this.dragMode = 'annotation';
    this.draggingAnnotationId = note.id;
    this.dragStartWorld = this.clientToWorld(event.clientX, event.clientY);
    this.initialAnnotationPos = { x: note.x, y: note.y };
  }

  onSvgMouseMove(event: MouseEvent): void {
    if (this.dragMode === 'none') return;

    if (this.dragMode === 'pan') {
      this.panX.set(event.clientX - this.dragStartClient.x);
      this.panY.set(event.clientY - this.dragStartClient.y);
      return;
    }

    const world = this.clientToWorld(event.clientX, event.clientY);

    if (this.dragMode === 'nodes') {
      const dx = world.x - this.dragStartWorld.x;
      const dy = world.y - this.dragStartWorld.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        this.didMoveDuringDrag = true;
      }
      this.nodes.update((list) =>
        list.map((n) => {
          const init = this.initialNodePositions.get(n.id);
          return init ? { ...n, x: Math.round(init.x + dx), y: Math.round(init.y + dy) } : n;
        })
      );
    } else if (this.dragMode === 'annotation' && this.draggingAnnotationId) {
      const dx = world.x - this.dragStartWorld.x;
      const dy = world.y - this.dragStartWorld.y;
      this.didMoveDuringDrag = true;
      this.annotations.update((list) =>
        list.map((a) =>
          a.id === this.draggingAnnotationId
            ? { ...a, x: this.initialAnnotationPos.x + dx, y: this.initialAnnotationPos.y + dy }
            : a
        )
      );
    } else if (this.dragMode === 'marquee') {
      const x = Math.min(this.dragStartWorld.x, world.x);
      const y = Math.min(this.dragStartWorld.y, world.y);
      const w = Math.abs(world.x - this.dragStartWorld.x);
      const h = Math.abs(world.y - this.dragStartWorld.y);
      this.marqueeBox.set({ x, y, w, h });

      const hits = this.nodes()
        .filter(
          (n) =>
            n.x + n.width >= x &&
            n.x <= x + w &&
            n.y + n.height >= y &&
            n.y <= y + h
        )
        .map((n) => n.id);
      this.selectedNodeIds.set(hits);
    }
  }

  onSvgMouseUp(): void {
    const shouldSave =
      (this.dragMode === 'nodes' || this.dragMode === 'annotation') &&
      this.didMoveDuringDrag;
    this.dragMode = 'none';
    this.draggingAnnotationId = null;
    this.marqueeBox.set(null);
    if (shouldSave) {
      void this.persistWorkspace();
    }
  }

  onSvgWheel(event: WheelEvent): void {
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.08 : -0.08;
    this.adjustZoom(delta);
  }

  onCanvasContextMenu(event: MouseEvent): void {
    event.preventDefault();
    const wrap = this.canvasWrapperRef?.nativeElement;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const world = this.clientToWorld(event.clientX, event.clientY);
    this.contextMenu.set({
      x: Math.min(rect.width - 215, event.clientX - rect.left),
      y: Math.min(rect.height - 210, event.clientY - rect.top),
      worldX: world.x,
      worldY: world.y,
    });
  }

  adjustZoom(delta: number): void {
    const next = Math.max(0.35, Math.min(2.2, Number((this.zoom() + delta).toFixed(2))));
    this.zoom.set(next);
  }

  resetViewport(): void {
    this.zoom.set(0.95);
    this.panX.set(40);
    this.panY.set(40);
  }

  spawnNodeAtCenter(): void {
    const worldX = Math.round((320 - this.panX()) / this.zoom());
    const worldY = Math.round((180 - this.panY()) / this.zoom());
    this.spawnNodeAt(worldX, worldY);
  }

  spawnNodeAt(x: number, y: number): void {
    const proj = this.activeProject();
    if (!proj) return;
    const dims = nodeDimensionsForType(this.newNodeType);
    const startIso = proj.startDate || format(new Date(), 'yyyy-MM-dd');
    const dueIso = format(addDays(new Date(startIso), 5), 'yyyy-MM-dd');

    const node: VisualNode = {
      id: uuidv4(),
      entityId: ['task', 'milestone', 'phase', 'risk', 'decision', 'deliverable'].includes(this.newNodeType)
        ? uuidv4()
        : undefined,
      type: this.newNodeType,
      label: `New ${this.newNodeType.charAt(0).toUpperCase() + this.newNodeType.slice(1)}`,
      description: '',
      notes: '',
      x: Math.round(x),
      y: Math.round(y),
      width: dims.width,
      height: dims.height,
      color: dims.color,
      status: 'todo',
      priority: 'medium',
      startDate: startIso,
      dueDate: dueIso,
      durationDays: this.newNodeType === 'milestone' ? 0 : 5,
      completionPercentage: 0,
    };

    this.nodes.update((list) => [...list, node]);
    this.selectedNodeIds.set([node.id]);
    this.activeTool.set('select');
    void this.persistWorkspace();
  }

  createConnection(sourceNodeId: string, targetNodeId: string): void {
    const exists = this.edges().some(
      (e) => e.sourceNodeId === sourceNodeId && e.targetNodeId === targetNodeId
    );
    if (exists) {
      this.toast.warning('Connection Exists', 'These two nodes are already connected.');
      return;
    }

    const edge: VisualEdge = {
      id: uuidv4(),
      sourceNodeId,
      targetNodeId,
      type: this.newEdgeType,
      label: this.newEdgeType === 'conditional' ? 'If Approved' : undefined,
    };
    this.edges.update((list) => [...list, edge]);
    this.selectedEdgeId.set(edge.id);
    this.selectedNodeIds.set([]);
    this.activeTool.set('select');
    void this.persistWorkspace();
  }

  removeEdge(edgeId: string): void {
    this.edges.update((list) => list.filter((e) => e.id !== edgeId));
    if (this.selectedEdgeId() === edgeId) this.selectedEdgeId.set(null);
    void this.persistWorkspace();
  }

  duplicateSelectedNodes(): void {
    const sel = new Set(this.selectedNodeIds());
    if (sel.size === 0) return;
    const copies: VisualNode[] = [];
    for (const orig of this.nodes()) {
      if (!sel.has(orig.id)) continue;
      copies.push({
        ...orig,
        id: uuidv4(),
        entityId: orig.entityId ? uuidv4() : undefined,
        label: `${orig.label} (Copy)`,
        x: orig.x + 36,
        y: orig.y + 36,
      });
    }
    this.nodes.update((list) => [...list, ...copies]);
    this.selectedNodeIds.set(copies.map((c) => c.id));
    void this.persistWorkspace();
  }

  groupSelectedNodes(): void {
    const sel = new Set(this.selectedNodeIds());
    const chosen = this.nodes().filter((n) => sel.has(n.id));
    if (chosen.length === 0) return;

    const minX = Math.min(...chosen.map((n) => n.x)) - 26;
    const minY = Math.min(...chosen.map((n) => n.y)) - 34;
    const maxX = Math.max(...chosen.map((n) => n.x + n.width)) + 26;
    const maxY = Math.max(...chosen.map((n) => n.y + n.height)) + 26;

    const grp: VisualGroup = {
      id: uuidv4(),
      label: `Workstream Group ${this.groups().length + 1}`,
      x: minX,
      y: minY,
      width: Math.max(220, maxX - minX),
      height: Math.max(130, maxY - minY),
      color: '#4F0606',
    };

    this.groups.update((list) => [...list, grp]);
    this.nodes.update((list) =>
      list.map((n) => (sel.has(n.id) ? { ...n, groupId: grp.id } : n))
    );
    this.selectedGroupId.set(grp.id);
    void this.persistWorkspace();
  }

  removeGroup(groupId: string): void {
    this.groups.update((list) => list.filter((g) => g.id !== groupId));
    this.nodes.update((list) =>
      list.map((n) => (n.groupId === groupId ? { ...n, groupId: undefined } : n))
    );
    this.selectedGroupId.set(null);
    void this.persistWorkspace();
  }

  deleteSelectedElements(): void {
    const selNodes = new Set(this.selectedNodeIds());
    if (selNodes.size > 0) {
      this.nodes.update((list) => list.filter((n) => !selNodes.has(n.id)));
      this.edges.update((list) =>
        list.filter((e) => !selNodes.has(e.sourceNodeId) && !selNodes.has(e.targetNodeId))
      );
      this.selectedNodeIds.set([]);
      void this.persistWorkspace();
      return;
    }

    const edgeId = this.selectedEdgeId();
    if (edgeId) {
      this.removeEdge(edgeId);
    }
  }

  updateSelectedNode(patch: Partial<VisualNode>): void {
    const node = this.primarySelectedNode();
    if (!node) return;
    this.nodes.update((list) =>
      list.map((n) => (n.id === node.id ? { ...n, ...patch } : n))
    );
    void this.persistWorkspace();
  }

  changeSelectedNodeType(nextType: DiagramNodeType): void {
    const dims = nodeDimensionsForType(nextType);
    this.updateSelectedNode({
      type: nextType,
      width: dims.width,
      height: dims.height,
      color: dims.color,
    });
  }

  updateSelectedEdge(patch: Partial<VisualEdge>): void {
    const edge = this.selectedEdge();
    if (!edge) return;
    this.edges.update((list) =>
      list.map((e) => (e.id === edge.id ? { ...e, ...patch } : e))
    );
    void this.persistWorkspace();
  }

  updateSelectedGroup(patch: Partial<VisualGroup>): void {
    const grp = this.selectedGroup();
    if (!grp) return;
    this.groups.update((list) =>
      list.map((g) => (g.id === grp.id ? { ...g, ...patch } : g))
    );
    void this.persistWorkspace();
  }

  async runAutoLayout(direction: 'RIGHT' | 'DOWN'): Promise<void> {
    if (this.nodes().length === 0) return;
    this.layingOut.set(true);
    try {
      const laidOut = await this.elkLayout.layoutNodes(
        this.nodes(),
        this.edges(),
        direction
      );
      this.nodes.set(laidOut);
      this.resetViewport();
      await this.persistWorkspace();
      this.toast.success('ELK.js Layout Applied', `Arranged ${laidOut.length} nodes (${direction}).`);
    } catch (err) {
      this.toast.error(
        'Auto-Layout Failed',
        err instanceof Error ? err.message : 'Unable to compute ELK layout.'
      );
    } finally {
      this.layingOut.set(false);
    }
  }

  async persistWorkspace(notify = false): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    const ws: VisualWorkspaceState = {
      nodes: this.nodes(),
      edges: this.edges(),
      groups: this.groups(),
      annotations: this.annotations(),
      zoom: this.zoom(),
      panX: this.panX(),
      panY: this.panY(),
    };
    await this.state.updateWorkspace(proj.id, ws);
    this.loadedProjectSignature = `${proj.id}:${this.activeProject()?.updatedAt ?? ''}`;
    if (notify) {
      this.toast.success('Workspace Saved', 'Synchronised with project tasks and dependencies.');
    }
  }

  exportDiagramSvg(): void {
    const svg = this.diagramSvgRef?.nativeElement;
    const proj = this.activeProject();
    if (svg && proj) {
      this.exportService.exportSvgElement(svg, `${proj.name}-visual-workspace`, {
        title: proj.name,
        subtitle: 'Visual workspace diagram',
        fitToContent: true,
      });
    }
  }

  exportDiagramPng(): void {
    const svg = this.diagramSvgRef?.nativeElement;
    const proj = this.activeProject();
    if (svg && proj) {
      this.exportService.exportSvgAsPng(svg, `${proj.name}-visual-workspace`, {
        title: proj.name,
        subtitle: 'Visual workspace diagram',
        fitToContent: true,
      });
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if (event.key === 'Escape') {
      this.connectingSourceId.set(null);
      this.contextMenu.set(null);
      this.activeTool.set('select');
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (this.selectedNodeIds().length > 0 || this.selectedEdgeId()) {
        event.preventDefault();
        this.deleteSelectedElements();
      }
    }
  }
}
