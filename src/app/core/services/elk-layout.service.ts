import { Injectable } from '@angular/core';
import ELK from 'elkjs/lib/elk.bundled.js';
import { VisualEdge, VisualNode } from '../models/project.model';

@Injectable({ providedIn: 'root' })
export class ElkLayoutService {
  private readonly elk = new ELK();

  async layoutNodes(
    nodes: VisualNode[],
    edges: VisualEdge[],
    direction: 'RIGHT' | 'DOWN' = 'RIGHT'
  ): Promise<VisualNode[]> {
    if (nodes.length === 0) return [];

    const nodeIds = new Set(nodes.map((n) => n.id));
    const validEdges = edges.filter(
      (e) =>
        nodeIds.has(e.sourceNodeId) &&
        nodeIds.has(e.targetNodeId) &&
        e.sourceNodeId !== e.targetNodeId
    );

    const graph = {
      id: 'flowpart-root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': direction,
        'elk.spacing.nodeNode': '48',
        'elk.layered.spacing.nodeNodeBetweenLayers': '92',
        'elk.padding': '[top=60,left=60,bottom=60,right=60]',
      },
      children: nodes.map((n) => ({
        id: n.id,
        width: n.width || 200,
        height: n.height || 84,
      })),
      edges: validEdges.map((e) => ({
        id: e.id,
        sources: [e.sourceNodeId],
        targets: [e.targetNodeId],
      })),
    };

    const laidOut = await this.elk.layout(graph);
    const posMap = new Map<string, { x: number; y: number }>();
    for (const child of laidOut.children ?? []) {
      posMap.set(child.id, {
        x: Math.round(child.x ?? 60),
        y: Math.round(child.y ?? 60),
      });
    }

    return nodes.map((n) => {
      const nextPos = posMap.get(n.id);
      return nextPos ? { ...n, x: nextPos.x, y: nextPos.y } : n;
    });
  }
}
