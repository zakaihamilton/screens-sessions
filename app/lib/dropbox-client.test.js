import { pollBatchMove } from './dropbox-client';

describe('dropbox-client', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('includes serialized check payload when pollBatchMove fails', async () => {
    jest.useFakeTimers();

    const failedCheck = {
      '.tag': 'failed',
      error: { '.tag': 'too_many_write_operations' },
    };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => failedCheck,
    });

    const promise = pollBatchMove({ '.tag': 'async_job_id', async_job_id: 'job-123' }, 'dbx-token');
    const expectation = expect(promise).rejects.toThrow(
      `Batch Job Failed: ${JSON.stringify(failedCheck)}`,
    );

    await jest.advanceTimersByTimeAsync(1000);
    await expectation;
  });
});
