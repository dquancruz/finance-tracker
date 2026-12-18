interface IndexedModel {
  collection: { indexes(): Promise<{ name?: string }[]> };
  /** Resolves to the names of the indexes it dropped, not the ones it built. */
  syncIndexes(): Promise<string[]>;
}

async function indexNames(model: IndexedModel): Promise<string[]> {
  try {
    const indexes = await model.collection.indexes();
    return indexes.map((index) => String(index.name));
  } catch (error) {
    // NamespaceNotFound: a new database has no collection yet
    if ((error as { code?: number }).code === 26) return [];
    throw error;
  }
}

/** Syncs one model and says which indexes it created and dropped. */
export async function syncModelIndexes(model: IndexedModel): Promise<string> {
  const before = await indexNames(model);
  const dropped = await model.syncIndexes();
  const created = (await indexNames(model)).filter(
    (name) =>
      name !== '_id_' && (!before.includes(name) || dropped.includes(name)),
  );
  const changes = [
    ...(created.length ? [`created ${created.join(', ')}`] : []),
    ...(dropped.length ? [`dropped ${dropped.join(', ')}`] : []),
  ];
  return changes.join('; ') || 'no changes';
}
