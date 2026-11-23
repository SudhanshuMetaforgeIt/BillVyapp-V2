import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AuthUserDto {
  @ApiPropertyOptional({ enum: ['IN', 'US'] }) phoneCountry?: string;
  @ApiPropertyOptional({ example: 'USD' }) currency?: string;
  @ApiPropertyOptional({ example: 'en-US' }) locale?: string;
  @ApiPropertyOptional() dateFormat?: string;
  @ApiPropertyOptional() timeFormat?: string;
  @ApiProperty() id: string;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty({ nullable: true }) email: string | null;
  @ApiProperty({ nullable: true, example: '9876543210' }) phone: string | null;
  @ApiProperty({ example: 'ADMIN' }) role: string;
  @ApiProperty({ nullable: true }) franchiseId: string | null;
  @ApiProperty({ nullable: true }) salonId: string | null;
  @ApiProperty({ nullable: true }) profilePhoto: string | null;
  @ApiProperty() isActive: boolean;

  /** Franchise SaaS coverage. Always true for SUPER_ADMIN / CUSTOMER. */
  @ApiProperty({
    description:
      'False when ADMIN/MANAGER/STAFF franchise has no active platform subscription',
  })
  subscriptionActive: boolean;

  @ApiPropertyOptional({ nullable: true })
  subscriptionPlanName?: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2027-09-30' })
  subscriptionEndsAt?: string | null;

  /** Present on GET /auth/me for profile summary. */
  @ApiPropertyOptional() createdAt?: Date;
  @ApiPropertyOptional({ nullable: true }) lastLoginAt?: Date | null;
  @ApiPropertyOptional({ nullable: true }) salonName?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'Asia/Kolkata' })
  timezone?: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'en' })
  language?: string | null;
}

/** Access token only — refresh token is delivered via HttpOnly cookie. */
export class AuthTokensDto {
  @ApiProperty() accessToken: string;
  @ApiProperty({ example: 'Bearer' }) tokenType: string;
}

export class AuthResponseDto extends AuthTokensDto {
  @ApiProperty({ type: AuthUserDto }) user: AuthUserDto;
}

export class MessageResponseDto {
  @ApiProperty({ example: 'OTP request processed successfully.' })
  message: string;
}

export class SendOtpResponseDto {
  @ApiProperty({ example: 'OTP request processed successfully.' })
  message: string;

  @ApiPropertyOptional({
    example: '482913',
    description:
      'Returned only when NODE_ENV is not production AND DEV_OTP_ENABLED=true. Never present in production.',
  })
  devOtp?: string;
}
