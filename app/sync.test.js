jest.mock('./lib/dropbox-client', () => ({
  dbxRpc: jest.fn(),
  getAccessToken: jest.fn(),
  listAllFolderEntries: jest.fn(),
  pollBatchMove: jest.fn(),
}));

jest.mock('./lib/spellcheck', () => ({
  getSpellChecker: jest.fn(),
}));

import * as dropboxActions from './dropbox';
import { getAccessToken } from './lib/dropbox-client';

describe('sync', () => {
  const originalFetch = global.fetch;
  const originalSyncUrl = process.env.SYNC_API_URL;
  const originalSyncSecret = process.env.SYNC_API_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalSyncUrl === undefined) {
      delete process.env.SYNC_API_URL;
    } else {
      process.env.SYNC_API_URL = originalSyncUrl;
    }
    if (originalSyncSecret === undefined) {
      delete process.env.SYNC_API_SECRET;
    } else {
      process.env.SYNC_API_SECRET = originalSyncSecret;
    }
  });

  it('does not expose getDropboxTokenForSync from app/dropbox.js', () => {
    expect(dropboxActions.getDropboxTokenForSync).toBeUndefined();
    expect(typeof dropboxActions.scanDropboxServer).toBe('function');
    expect(typeof dropboxActions.moveFilesServer).toBe('function');
  });

  it('imports getAccessToken from dropbox-client and sends it to the sync endpoint', async () => {
    process.env.SYNC_API_URL = 'https://sync.example.com/';
    process.env.SYNC_API_SECRET = 'sync-secret';
    getAccessToken.mockResolvedValue('fresh-dbx-token');
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'started' }),
    });

    const { startFullSyncProcess } = await import('./sync');
    const result = await startFullSyncProcess();

    expect(getAccessToken).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith('https://sync.example.com/sync', {
      method: 'POST',
      headers: {
        'x-api-key': 'sync-secret',
        'x-db-token': 'fresh-dbx-token',
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });
    expect(result).toEqual({ status: 'started' });
  });
});
