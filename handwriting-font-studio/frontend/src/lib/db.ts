import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { FontProject } from '../types/project'

/**
 * Browser storage. Project JSON and image blobs live in separate stores so listing projects
 * never loads images.
 */
interface StudioDB extends DBSchema {
  projects: { key: string; value: FontProject; indexes: { updatedAt: number } }
  images: { key: string; value: { id: string; projectId: string; blob: Blob; createdAt: number }; indexes: { projectId: string } }
}

const DB_NAME = 'handwriting-font-studio'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<StudioDB>> | null = null

export function getDB(): Promise<IDBPDatabase<StudioDB>> {
  dbPromise ??= openDB<StudioDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      const projects = db.createObjectStore('projects', { keyPath: 'id' })
      projects.createIndex('updatedAt', 'updatedAt')
      const images = db.createObjectStore('images', { keyPath: 'id' })
      images.createIndex('projectId', 'projectId')
    },
  })
  return dbPromise
}

/** For tests: forget the cached connection. */
export function resetDBConnection() {
  dbPromise = null
}

export async function listProjects(): Promise<FontProject[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex('projects', 'updatedAt')
  return all.reverse()
}

export async function getProject(id: string): Promise<FontProject | undefined> {
  return (await getDB()).get('projects', id)
}

export async function putProject(project: FontProject): Promise<void> {
  await (await getDB()).put('projects', project)
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['projects', 'images'], 'readwrite')
  await tx.objectStore('projects').delete(id)
  const index = tx.objectStore('images').index('projectId')
  for (let cursor = await index.openCursor(id); cursor; cursor = await cursor.continue()) {
    await cursor.delete()
  }
  await tx.done
}

export async function putImage(projectId: string, blob: Blob, id: string = crypto.randomUUID()): Promise<string> {
  await (await getDB()).put('images', { id, projectId, blob, createdAt: Date.now() })
  return id
}

export async function getImage(id: string): Promise<Blob | undefined> {
  return (await (await getDB()).get('images', id))?.blob
}

export async function deleteImage(id: string): Promise<void> {
  await (await getDB()).delete('images', id)
}
