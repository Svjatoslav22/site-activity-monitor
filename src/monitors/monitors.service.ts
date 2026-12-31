import {
  BadRequestException,
  Injectable,
  Inject,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Monitor, MonitorDocument } from './schemas/monitor.schema';
import { CreateMonitorDto } from './dto/create-monitor.dto';
import { UpdateMonitorDto } from './dto/update-monitor.dto';
import { SchedulerService } from '../scheduler/scheduler.service';
import { normalizeAndValidateMonitorUrl } from '../common/url-validator';

const MIN_INTERVAL_MINUTES = 1;
const MAX_INTERVAL_MINUTES = 1440;
const DEFAULT_INTERVAL_MINUTES = 5;

@Injectable()
export class MonitorsService {
  constructor(
    @InjectModel(Monitor.name) private monitorModel: Model<MonitorDocument>,
    @Inject(forwardRef(() => SchedulerService))
    private schedulerService: SchedulerService,
  ) {}

  private assertValidId(id: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Монітор не знайдено');
    }
  }

  private validateName(name: unknown): string {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    if (!trimmed) {
      throw new BadRequestException('Вкажіть назву сайту');
    }
    if (trimmed.length > 120) {
      throw new BadRequestException(
        'Назва сайту занадто довга (макс. 120 символів)',
      );
    }
    return trimmed;
  }

  private validateInterval(interval: unknown): number {
    const value = Number(interval);
    if (
      !Number.isInteger(value) ||
      value < MIN_INTERVAL_MINUTES ||
      value > MAX_INTERVAL_MINUTES
    ) {
      throw new BadRequestException(
        `Інтервал перевірки має бути цілим числом від ${MIN_INTERVAL_MINUTES} до ${MAX_INTERVAL_MINUTES} хв`,
      );
    }
    return value;
  }

  async create(userId: string, dto: CreateMonitorDto) {
    const name = this.validateName(dto?.name);
    const url = normalizeAndValidateMonitorUrl(dto?.url);
    const interval =
      dto?.interval === undefined
        ? DEFAULT_INTERVAL_MINUTES
        : this.validateInterval(dto.interval);
    const isActive = typeof dto?.isActive === 'boolean' ? dto.isActive : true;

    const monitor = await this.monitorModel.create({
      userId,
      name,
      url,
      interval,
      isActive,
    });

    if (monitor.isActive) {
      this.schedulerService.startMonitor(monitor);
    }

    return monitor;
  }

  async findAll(userId: string) {
    return this.monitorModel.find({ userId }).sort({ createdAt: -1 });
  }

  async findOne(id: string, userId: string) {
    this.assertValidId(id);
    return this.monitorModel.findOne({ _id: id, userId });
  }

  async update(id: string, userId: string, dto: UpdateMonitorDto) {
    this.assertValidId(id);

    const updateData: Partial<
      Pick<Monitor, 'name' | 'url' | 'interval' | 'isActive'>
    > = {};

    if (dto?.name !== undefined) {
      updateData.name = this.validateName(dto.name);
    }
    if (dto?.url !== undefined) {
      updateData.url = normalizeAndValidateMonitorUrl(dto.url);
    }
    if (dto?.interval !== undefined) {
      updateData.interval = this.validateInterval(dto.interval);
    }
    if (dto?.isActive !== undefined) {
      if (typeof dto.isActive !== 'boolean') {
        throw new BadRequestException(
          'Поле isActive має бути булевим значенням',
        );
      }
      updateData.isActive = dto.isActive;
    }

    const updated = await this.monitorModel.findOneAndUpdate(
      { _id: id, userId },
      updateData,
      { new: true },
    );

    if (!updated) {
      throw new NotFoundException('Монітор не знайдено');
    }

    // Перезапускаємо таймер, щоб застосувати новий інтервал/URL
    this.schedulerService.stopMonitor(id);
    if (updated.isActive) {
      this.schedulerService.startMonitor(updated);
    }

    return updated;
  }

  async remove(id: string, userId: string) {
    this.assertValidId(id);
    const deleted = await this.monitorModel.findOneAndDelete({
      _id: id,
      userId,
    });
    if (!deleted) {
      throw new NotFoundException('Монітор не знайдено');
    }
    this.schedulerService.stopMonitor(id);
    return deleted;
  }

  async setActive(id: string, userId: string, isActive: boolean) {
    this.assertValidId(id);
    const updated = await this.monitorModel.findOneAndUpdate(
      { _id: id, userId },
      { isActive },
      { new: true },
    );

    if (!updated) {
      throw new NotFoundException('Монітор не знайдено');
    }

    if (isActive) {
      this.schedulerService.startMonitor(updated);
    } else {
      this.schedulerService.stopMonitor(id);
    }

    return updated;
  }
}
