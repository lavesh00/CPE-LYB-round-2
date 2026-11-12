import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { INTAKE_DECISIONS, PLASTIC_TYPES, QUALITY_GRADES } from '../common/domain';
import type { IntakeDecision, PlasticType, QualityGrade } from '../common/domain';

export class CreateListingDto {
  @IsUUID()
  classificationId!: string;

  /** The type the generator confirms or chooses. */
  @IsIn(PLASTIC_TYPES)
  plasticType!: PlasticType;

  /** Required when the classification needed review: the human looked at it. */
  @IsOptional()
  @IsBoolean()
  reviewed?: boolean;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.5, { message: 'Quantity must be at least 0.5 kg' })
  @Max(5000, { message: 'Quantity above 5,000 kg should be split into several listings' })
  estimatedKg!: number;

  @IsDateString()
  pickupFrom!: string;

  @IsDateString()
  pickupTo!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}

export class RequestPickupDto {
  @IsUUID()
  collectorId!: string;
}

export class ReasonDto {
  @IsString()
  @Length(3, 300, { message: 'Give a short reason (3-300 characters)' })
  reason!: string;
}

export class ScheduleDto {
  @IsDateString()
  scheduledFor!: string;
}

export class CollectDto {
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(10000)
  actualKg!: number;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  note?: string;
}

export class CreateBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  listingIds!: string[];
}

export class DispatchDto {
  @IsUUID()
  recyclerId!: string;
}

export class ReceiveDto {
  @IsIn(PLASTIC_TYPES)
  verifiedType!: PlasticType;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  @Max(100000)
  receivedKg!: number;

  @IsIn(QUALITY_GRADES)
  qualityGrade!: QualityGrade;

  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(100)
  contaminationPct!: number;

  @IsIn(INTAKE_DECISIONS)
  decision!: IntakeDecision;

  @ValidateIf((o: ReceiveDto) => o.decision !== 'REJECTED')
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  acceptedKg?: number;

  @ValidateIf((o: ReceiveDto) => o.decision === 'REJECTED')
  @IsString()
  @Length(3, 300, { message: 'Give a reason for rejecting the batch' })
  rejectReason?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}

export class RecycleDto {
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0.1)
  outputKg!: number;
}
