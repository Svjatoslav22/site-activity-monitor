import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import axios from 'axios';
import { Check, CheckDocument } from './schemas/check.schema';
import { Monitor, MonitorDocument } from '../monitors/schemas/monitor.schema';
import {
  assertSafeResolvedHost,
  normalizeAndValidateMonitorUrl,
} from '../common/url-validator';

const MAX_REDIRECTS = 5;

@Injectable()
export class ChecksService {
  constructor(
    @InjectModel(Check.name) private checkModel: Model<CheckDocument>,
    @InjectModel(Monitor.name) private monitorModel: Model<MonitorDocument>,
  ) {}

  private async fetchWithSafeRedirects(initialUrl: string) {
    let currentUrl = normalizeAndValidateMonitorUrl(initialUrl);

    for (
      let redirectCount = 0;
      redirectCount <= MAX_REDIRECTS;
      redirectCount++
    ) {
      const parsed = new URL(currentUrl);
      await assertSafeResolvedHost(parsed.hostname);

      const response = await axios.get(currentUrl, {
        timeout: 10000,
        maxRedirects: 0,
        validateStatus: () => true,
      });

      const isRedirect = response.status >= 300 && response.status < 400;
      const location = response.headers?.location as string | undefined;
      if (!isRedirect || !location) {
        return response;
      }

      if (redirectCount === MAX_REDIRECTS) {
        throw new Error('Перевищено максимальну кількість перенаправлень');
      }

      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = normalizeAndValidateMonitorUrl(nextUrl);
    }

    throw new Error('Перевищено максимальну кількість перенаправлень');
  }

  async runCheck(monitor: MonitorDocument) {
    const start = Date.now();
    let status = 'down';
    let statusCode: number | null = null;
    let errorMsg: string | null = null;

    try {
      const response = await this.fetchWithSafeRedirects(monitor.url);

      statusCode = response.status;
      if (statusCode < 400) {
        status = 'up';
      } else {
        errorMsg = `HTTP Помилка: ${statusCode}`;
      }
    } catch (err: unknown) {
      errorMsg = err instanceof Error ? err.message : 'Unknown error';
    }

    const responseTime = Date.now() - start;
    const previousStatus = monitor.lastStatus;
    const monitorId = monitor._id.toString();

    await this.checkModel.create({
      monitorId,
      status,
      responseTime,
      statusCode,
      error: errorMsg,
    });

    await this.monitorModel.findByIdAndUpdate(monitorId, {
      lastStatus: status,
      lastCheckedAt: new Date(),
    });

    // ... в кінці методу runCheck
    return {
      status,
      responseTime,
      statusCode,
      previousStatus,
      error: errorMsg,
    };
  }

  async getHistory(monitorId: string) {
    return this.checkModel
      .find({ monitorId })
      .sort({ createdAt: -1 })
      .limit(50);
  }

  async getStats(monitorId: string) {
    const objectId = Types.ObjectId.isValid(monitorId)
      ? new Types.ObjectId(monitorId)
      : monitorId;

    const [totalChecks, upChecks, latestCheck, avgResult, monitor] =
      await Promise.all([
        this.checkModel.countDocuments({ monitorId }),
        this.checkModel.countDocuments({
          monitorId,
          status: 'up',
        }),
        this.checkModel.findOne({ monitorId }).sort({ createdAt: -1 }),
        this.checkModel.aggregate<{ avg: number }>([
          {
            $match: {
              monitorId: objectId,
              status: 'up',
              responseTime: { $gt: 0 },
            },
          },
          { $group: { _id: null, avg: { $avg: '$responseTime' } } },
        ]),
        this.monitorModel.findById(monitorId),
      ]);

    const uptimePercentage =
      totalChecks === 0
        ? 100
        : Math.round((upChecks / totalChecks) * 10000) / 100;

    const averageResponseTime =
      avgResult[0]?.avg ?? latestCheck?.responseTime ?? null;
    const latestPing = latestCheck?.responseTime ?? null;
    const lastCheck =
      monitor?.lastCheckedAt ??
      (latestCheck as { createdAt?: Date } | null)?.createdAt ??
      null;

    return {
      uptimePercentage,
      uptimePercent: uptimePercentage,
      averageResponseTime,
      latestPing,
      lastCheck,
      totalChecks,
      lastStatus: latestCheck?.status ?? monitor?.lastStatus ?? 'unknown',
    };
  }
}
