import { syncModelIndexes } from './sync-model-indexes';

/** A model whose collection holds `before`, then `after` once synced. */
function model(before: string[] | Error, after: string[], dropped: string[]) {
  const named = (names: string[]) => names.map((name) => ({ name }));
  const indexes = jest.fn();
  if (before instanceof Error) indexes.mockRejectedValueOnce(before);
  else indexes.mockResolvedValueOnce(named(before));
  indexes.mockResolvedValueOnce(named(after));
  return {
    collection: { indexes },
    syncIndexes: jest.fn().mockResolvedValue(dropped),
  };
}

describe('syncModelIndexes', () => {
  it('reports the indexes it creates on a collection that does not exist', async () => {
    const missing = Object.assign(new Error('ns does not exist'), { code: 26 });

    await expect(
      syncModelIndexes(model(missing, ['_id_', 'email_1'], [])),
    ).resolves.toBe('created email_1');
  });

  it('says there are no changes when nothing differs', async () => {
    const names = ['_id_', 'email_1'];

    await expect(syncModelIndexes(model(names, names, []))).resolves.toBe(
      'no changes',
    );
  });

  it('reports an index rebuilt under the same name, and one removed', async () => {
    await expect(
      syncModelIndexes(
        model(
          ['_id_', 'email_1', 'old_1'],
          ['_id_', 'email_1'],
          ['email_1', 'old_1'],
        ),
      ),
    ).resolves.toBe('created email_1; dropped email_1, old_1');
  });

  it('does not sync when the existing indexes cannot be read', async () => {
    const denied = Object.assign(new Error('not authorized'), { code: 13 });
    const target = model(denied, [], []);

    await expect(syncModelIndexes(target)).rejects.toThrow('not authorized');
    expect(target.syncIndexes).not.toHaveBeenCalled();
  });
});
