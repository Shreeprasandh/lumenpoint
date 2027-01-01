import React, { useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  type Node,
  type Edge,
  MarkerType,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Download, Sparkles } from 'lucide-react';
import type { MindmapEdgeData, MindmapNodeData } from '../../server/handlers';

interface MindmapCanvasProps {
  nodes: MindmapNodeData[];
  edges: MindmapEdgeData[];
  title: string;
}

const CATEGORY_STYLES: Record<
  MindmapNodeData['category'],
  { bg: string; border: string; text: string; badge: string }
> = {
  core: {
    bg: '#3D1F0F',
    border: '#3D1F0F',
    text: '#FAF6F2',
    badge: '#B08401',
  },
  concept: {
    bg: '#683B2B',
    border: '#683B2B',
    text: '#FAF6F2',
    badge: '#D49E8D',
  },
  detail: {
    bg: '#FAF6F2',
    border: '#683B2B',
    text: '#3D1F0F',
    badge: '#683B2B',
  },
  example: {
    bg: '#F3ECE4',
    border: '#B08401',
    text: '#3D1F0F',
    badge: '#B08401',
  },
};

function computeTreeLayout(rawNodes: MindmapNodeData[], rawEdges: MindmapEdgeData[]) {
  const childrenMap = new Map<string, string[]>();
  const parentSet = new Set<string>();

  for (const edge of rawEdges) {
    if (!childrenMap.has(edge.source)) childrenMap.set(edge.source, []);
    childrenMap.get(edge.source)!.push(edge.target);
    parentSet.add(edge.target);
  }

  const root =
    rawNodes.find((n) => n.category === 'core') ||
    rawNodes.find((n) => !parentSet.has(n.id)) ||
    rawNodes[0];

  const levels = new Map<string, number>();
  const visited = new Set<string>();

  if (root) {
    const queue: { id: string; depth: number }[] = [{ id: root.id, depth: 0 }];
    while (queue.length > 0) {
      const { id, depth } = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      levels.set(id, depth);
      for (const childId of childrenMap.get(id) || []) {
        if (!visited.has(childId)) {
          queue.push({ id: childId, depth: depth + 1 });
        }
      }
    }
  }

  // Assign any disconnected nodes to depth 1
  for (const n of rawNodes) {
    if (!levels.has(n.id)) levels.set(n.id, 1);
  }

  const byDepth = new Map<number, MindmapNodeData[]>();
  for (const n of rawNodes) {
    const d = levels.get(n.id) ?? 1;
    if (!byDepth.has(d)) byDepth.set(d, []);
    byDepth.get(d)!.push(n);
  }

  const flowNodes: Node[] = [];
  const HORIZONTAL_GAP = 240;
  const VERTICAL_GAP = 140;

  for (const [depth, group] of byDepth.entries()) {
    const totalWidth = (group.length - 1) * HORIZONTAL_GAP;
    group.forEach((node, idx) => {
      const palette = CATEGORY_STYLES[node.category] || CATEGORY_STYLES.detail;
      flowNodes.push({
        id: node.id,
        position: {
          x: idx * HORIZONTAL_GAP - totalWidth / 2,
          y: depth * VERTICAL_GAP,
        },
        sourcePosition: Position.Bottom,
        targetPosition: Position.Top,
        data: {
          label: node.label,
          summary: node.summary,
          category: node.category,
        },
        style: {
          background: palette.bg,
          color: palette.text,
          border: `1.5px solid ${palette.border}`,
          borderRadius: '14px',
          padding: '10px 14px',
          fontSize: '12px',
          fontWeight: node.category === 'core' ? 700 : 600,
          width: 195,
          textAlign: 'center' as const,
          boxShadow: '0 6px 18px rgba(61, 31, 15, 0.08)',
          cursor: 'pointer',
        },
      });
    });
  }

  const flowEdges: Edge[] = rawEdges.map((e, i) => ({
    id: `e-${e.source}-${e.target}-${i}`,
    source: e.source,
    target: e.target,
    label: e.label,
    type: 'smoothstep',
    animated: false,
    style: { stroke: '#683B2B', strokeWidth: 1.5, opacity: 0.6 },
    labelStyle: { fontSize: 10, fill: '#683B2B', fontWeight: 500 },
    labelBgStyle: { fill: '#FAF6F2', fillOpacity: 0.9 },
    markerEnd: { type: MarkerType.ArrowClosed, color: '#683B2B' },
  }));

  return { flowNodes, flowEdges };
}

const MindmapCanvas: React.FC<MindmapCanvasProps> = ({ nodes, edges, title }) => {
  const [selectedNode, setSelectedNode] = useState<MindmapNodeData | null>(
    () => nodes.find((n) => n.category === 'core') || nodes[0] || null
  );

  const { flowNodes, flowEdges } = useMemo(
    () => computeTreeLayout(nodes, edges),
    [nodes, edges]
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ title, nodes, edges }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-mindmap.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!nodes.length) {
    return (
      <div className="h-[460px] flex items-center justify-center text-[#683B2B]/60 text-sm">
        No mindmap nodes generated yet.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[480px]">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#683B2B]/15 bg-[#FAF6F2]">
        <div className="flex items-center gap-2 text-xs text-[#683B2B]/80">
          <Sparkles className="w-3.5 h-3.5 text-[#B08401]" />
          <span>Click any node to inspect · Drag &amp; scroll to explore</span>
        </div>
        <button
          onClick={handleExportJson}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg border border-[#683B2B]/20 text-[#683B2B] hover:bg-[#683B2B] hover:text-white transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Export JSON
        </button>
      </div>

      <div className="flex-1 relative bg-[#FAF6F2]">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          onNodeClick={(_, node) => {
            const found = nodes.find((n) => n.id === node.id);
            if (found) setSelectedNode(found);
          }}
        >
          <Background color="#D49E8D" gap={20} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {selectedNode && (
        <div className="px-4 py-3 border-t border-[#683B2B]/15 bg-white/90 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-[#683B2B]/10 text-[#683B2B]">
                {selectedNode.category}
              </span>
              <h4 className="text-sm font-semibold text-[#3D1F0F]">{selectedNode.label}</h4>
            </div>
            <p className="text-xs text-[#683B2B]/85 leading-relaxed">{selectedNode.summary}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default MindmapCanvas;
