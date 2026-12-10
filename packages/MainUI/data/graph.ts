/*
 *************************************************************************
 * The contents of this file are subject to the Etendo License
 * (the "License"), you may not use this file except in compliance with
 * the License.
 * You may obtain a copy of the License at
 * https://github.com/etendosoftware/etendo_core/blob/main/legal/Etendo_license.txt
 * Software distributed under the License is distributed on an
 * "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or
 * implied. See the License for the specific language governing rights
 * and limitations under the License.
 * All portions are Copyright © 2021–2025 FUTIT SERVICES, S.L
 * All Rights Reserved.
 * Contributor(s): Futit Services S.L.
 *************************************************************************
 */

// biome-ignore lint/style/useNodejsImportProtocol: <explanation>
import EventEmitter from "events";
import { logger } from "@/utils/logger";
import type { EntityData, Tab } from "@workspaceui/api-client/src/api/types";

type GraphNode<T> = {
  value: T;
  neighbors: Set<GraphNode<T>>;
  selected?: EntityData;
  selectedMultiple: EntityData[];
  records?: EntityData[];
};

const hasId = (record?: EntityData) => record?.id !== undefined && record.id !== null && record.id !== "";

/** Both are the same saved record (a refreshed copy counts); records without an id are never the same. */
export const isSameRecordId = (previous: EntityData | undefined, next: EntityData): boolean =>
  hasId(previous) && hasId(next) && String(previous?.id) === String(next.id);

/** Both lists hold the same saved records, in the same order. */
export const isSameRecordIds = (previous: EntityData[], next: EntityData[]): boolean =>
  previous.length > 0 &&
  previous.length === next.length &&
  previous.every((record, index) => isSameRecordId(record, next[index]));

export type GraphEvents = {
  selected: [tab: Tab, record: EntityData];
  unselected: [tab: Tab];
  selectedMultiple: [tab: Tab, records: EntityData[]];
  unselectedMultiple: [tab: Tab];
};

export type GraphEventListener<K extends keyof GraphEvents> = (...args: GraphEvents[K]) => void;

export type GraphEventNames = keyof GraphEvents;

export class Graph<T extends Tab> extends EventEmitter<GraphEvents> {
  public nodes: Map<string, GraphNode<T>>;
  /** Parent of every tab that has one, kept by addEdge so getParent does not scan the whole graph. */
  private parents: Map<string, GraphNode<T>>;
  private activeLevels: number[];

  public constructor(tabs: T[]) {
    super();
    this.setMaxListeners(50);
    this.nodes = new Map();
    this.parents = new Map();
    this.activeLevels = [];

    tabs.forEach(this.addNode);
    this.buildGraph(tabs);
  }

  private buildGraph = (tabs: T[]) => {
    // Sort tabs by sequence
    const sortedTabs = [...tabs].sort((a, b) => {
      if (a.tabLevel !== b.tabLevel) {
        return a.tabLevel - b.tabLevel;
      }
      return ((a as any).sequenceNumber || 0) - ((b as any).sequenceNumber || 0);
    });

    const lastTabAtLevel = new Map<number, string>();

    for (const tab of sortedTabs) {
      lastTabAtLevel.set(tab.tabLevel, tab.id);

      if (tab.parentTabId) {
        this.addEdge(tab.parentTabId, tab.id);
      } else if (tab.tabLevel > 0) {
        this.inferParent(tab, lastTabAtLevel);
      }
    }
  };

  private inferParent = (tab: T, lastTabAtLevel: Map<number, string>) => {
    let bestParentLevel = -1;
    // Search backwards for the closest parent level
    for (let l = tab.tabLevel - 1; l >= 0; l--) {
      if (lastTabAtLevel.has(l)) {
        bestParentLevel = l;
        break;
      }
    }

    if (bestParentLevel !== -1) {
      const parentId = lastTabAtLevel.get(bestParentLevel);
      if (parentId) {
        this.addEdge(parentId, tab.id);
      }
    }
  };

  private addNode = (value: T) => {
    if (!this.nodes.has(value.id)) {
      this.nodes.set(value.id, { value, neighbors: new Set(), selectedMultiple: [] });
    }

    return this;
  };

  private addEdge = (sourceId: string, destinationId: string) => {
    const sourceNode = this.nodes.get(sourceId);
    const destNode = this.nodes.get(destinationId);

    if (!sourceNode || !destNode) {
      logger.warn("Both nodes must exist before adding an edge", { sourceNode, destNode });

      return this;
    }

    sourceNode.neighbors.add(destNode);
    if (!this.parents.has(destinationId)) {
      this.parents.set(destinationId, sourceNode);
    }

    return this;
  };

  // Not named `toJSON`: JSON.stringify calls that on any object, passing the property key as the argument.
  public toTree = (rootId: string) => {
    const rootNode = this.nodes.get(rootId);
    if (!rootNode) throw new Error("Root node not found");

    return this.buildJSON(rootNode);
  };

  private buildJSON = (node: GraphNode<T>): unknown => {
    return {
      id: node.value.id,
      name: node.value.name,
      children: Array.from(node.neighbors).map(this.buildJSON),
    };
  };

  public printTree = (rootId: string) => {
    const rootNode = this.nodes.get(rootId);
    if (!rootNode) throw new Error("Root node not found");

    const printNode = (node: GraphNode<T>, level: number) => {
      for (const child of node.neighbors) {
        printNode(child, level + 1);
      }
    };

    printNode(rootNode, 0);
  };

  public setActiveLevels = (level: number) => {
    const trimmed = this.activeLevels.filter((lvl) => lvl < level);

    if (trimmed[trimmed.length - 1] !== level) {
      this.activeLevels = [...trimmed, level].slice(-2);
    } else {
      this.activeLevels = trimmed;
    }
  };

  public getChildren = (tab?: Tab) => {
    if (tab) {
      const node = this.nodes.get(tab.id);

      if (node) {
        return Array.from(node.neighbors).map((child) => child.value);
      }
    }
  };

  public getParent = (tab?: Tab) => {
    if (tab) {
      return this.parents.get(tab.id)?.value;
    }
  };

  public setSelected = (tab?: Tab, record: EntityData = {}) => {
    if (tab) {
      const node = this.nodes.get(tab.id);

      if (node) {
        const sameRecord = isSameRecordId(node.selected, record);
        node.selected = record;
        // A refreshed copy of the same record keeps its children's selection: they still belong to it.
        if (!sameRecord) node.neighbors.forEach(this.clearSelectedNode);

        this.emit("selected", tab, record);
      }
    }
  };

  public clearSelected = (tab?: Tab) => {
    if (tab) {
      const node = this.nodes.get(tab.id);

      if (node) {
        this.clearSelectedNode(node);

        this.emit("unselected", tab);
      }
    }
  };

  public clear = (tab?: Tab) => {
    this.clearSelected(tab);
    this.clearSelectedMultiple(tab);
  };

  private clearSelectedNode = (node: GraphNode<T>) => {
    node.selected = undefined;
    node.neighbors.forEach(this.clearSelectedNode);
  };

  public setSelectedMultiple = (tab?: Tab, records: EntityData[] = []) => {
    if (tab) {
      const node = this.nodes.get(tab.id);

      if (node) {
        const sameRecords = isSameRecordIds(node.selectedMultiple, records);
        node.selectedMultiple = records;
        if (!sameRecords) node.neighbors.forEach(this.clearSelectedMultipleNode);

        this.emit("selectedMultiple", tab, records);
      }
    }
  };

  public clearSelectedMultiple = (tab?: Tab) => {
    if (tab) {
      const node = this.nodes.get(tab.id);

      if (node) {
        this.clearSelectedMultipleNode(node);

        this.emit("unselectedMultiple", tab);
      }
    }
  };

  private clearSelectedMultipleNode = (node: GraphNode<T>) => {
    node.selectedMultiple = [];
    node.neighbors.forEach(this.clearSelectedMultipleNode);
  };

  public getSelected = (tab?: Tab) => {
    return tab ? this.nodes.get(tab.id)?.selected : undefined;
  };

  public getSelectedMultiple = (tab?: Tab) => {
    return tab ? this.nodes.get(tab.id)?.selectedMultiple : undefined;
  };

  public setRecords = (tab?: Tab, records: EntityData[] = []) => {
    if (tab) {
      const node = this.nodes.get(tab.id);

      if (node) {
        node.records = records;
      }
    }
  };

  public getRecord = (tab: Tab, recordId: string) => {
    const node = this.nodes.get(tab.id);
    return node?.records?.find((r) => String(r.id) === recordId);
  };
}

export default Graph;
