import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UserRoleSummaryDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty({ example: 'ADMIN' }) code: string;
}

export class UserSalonSummaryDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
}

export class UserResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() roleId: string;
  @ApiProperty({ type: UserRoleSummaryDto }) role: UserRoleSummaryDto;
  @ApiPropertyOptional({ nullable: true }) franchiseId: string | null;
  @ApiPropertyOptional({ nullable: true }) salonId: string | null;
  @ApiPropertyOptional({ type: UserSalonSummaryDto, nullable: true })
  salon?: UserSalonSummaryDto | null;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty({ nullable: true }) email: string | null;
  @ApiPropertyOptional({ nullable: true }) phone: string | null;
  @ApiPropertyOptional({ nullable: true }) profilePhoto: string | null;
  @ApiPropertyOptional({
    nullable: true,
    description: 'Monthly salary in INR',
    example: '35000.00',
  })
  salary: string | null;
  @ApiProperty() isActive: boolean;
  @ApiPropertyOptional({ nullable: true }) lastLoginAt: Date | null;
  @ApiProperty() createdAt: Date;
  @ApiPropertyOptional({ nullable: true }) joinedAt?: Date | null;
  @ApiProperty() updatedAt: Date;
}
