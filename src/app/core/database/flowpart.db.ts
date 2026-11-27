import Dexie, { Table } from 'dexie';
import {
  ProcessDataset,
  Project,
  ProjectVersionSnapshot,
  Scenario,
} from '../models/project.model';

export class FlowPartDatabase extends Dexie {
  projects!: Table<Project, string>;
  scenarios!: Table<Scenario, string>;
  versions!: Table<ProjectVersionSnapshot, string>;
  processDatasets!: Table<ProcessDataset, string>;

  constructor() {
    super('FlowPartLocalDB');
    this.version(1).stores({
      projects: 'id, name, status, category, updatedAt, createdAt',
      scenarios: 'id, projectId, updatedAt',
      versions: 'id, projectId, versionNumber, createdAt',
      processDatasets: 'id, projectId, importedAt',
    });
  }
}

export const flowPartDb = new FlowPartDatabase();
