import { LazyModuleLoader } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { LazyLoadingModule } from './lazy-loading.module';
import { LazyReportService } from './lazy-report.service';

describe('Lazy module initialization', () => {
  it('only loads the optional module on first use and shares concurrent loads', async () => {
    const module = await Test.createTestingModule({
      imports: [LazyLoadingModule],
    }).compile();
    const reports = module.get(LazyReportService);
    const load = jest.spyOn(module.get(LazyModuleLoader), 'load');
    expect(reports.status()).toEqual({ loaded: false });
    expect(load).not.toHaveBeenCalled();
    await expect(
      Promise.all([reports.summarize(5), reports.summarize(10)]),
    ).resolves.toEqual([
      { count: 5, sum: 15 },
      { count: 10, sum: 55 },
    ]);
    expect(reports.status()).toEqual({ loaded: true });
    expect(load).toHaveBeenCalledTimes(1);
    await reports.summarize(20);
    expect(load).toHaveBeenCalledTimes(1);
    await module.close();
  });

  it('allows initialization to be retried after failure', async () => {
    const module = await Test.createTestingModule({
      imports: [LazyLoadingModule],
    }).compile();
    const reports = module.get(LazyReportService);
    jest
      .spyOn(module.get(LazyModuleLoader), 'load')
      .mockRejectedValueOnce(new Error('unavailable'));
    await expect(reports.summarize(5)).rejects.toThrow('unavailable');
    expect(reports.status()).toEqual({ loaded: false });
    await expect(reports.summarize(5)).resolves.toEqual({ count: 5, sum: 15 });
    await module.close();
  });
});
