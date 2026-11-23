import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Gender } from '../../common/enums/gender.enum';

export class CustomerResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() userId: string;
  @ApiProperty({ example: 'CUST-A1B2C3D4' }) customerCode: string;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiPropertyOptional({ nullable: true }) email: string | null;
  @ApiProperty() phone: string;
  @ApiPropertyOptional({ nullable: true }) profilePhoto: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date' })
  dateOfBirth: Date | null;
  @ApiProperty({ enum: Gender }) gender: Gender;
  @ApiProperty({
    description: 'Taken from the related User.isActive field',
  })
  isActive: boolean;
  @ApiPropertyOptional({ example: 5 })
  totalBills?: number;
  @ApiPropertyOptional({ example: '12450.00' })
  totalSpent?: string;
  @ApiPropertyOptional({ nullable: true })
  lastVisit?: string | null;
  @ApiPropertyOptional({ nullable: true })
  branchName?: string | null;
  @ApiPropertyOptional({ nullable: true })
  salonId?: string | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
