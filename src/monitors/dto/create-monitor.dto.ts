export class CreateMonitorDto {
  name!: string;
  url!: string;
  interval?: number;
  isActive?: boolean;
}
