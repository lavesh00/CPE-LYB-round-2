import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PLASTIC_TYPES, PlasticType, SELF_REGISTER_ROLES } from '../common/domain';

export class PartnerProfileDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Choose at least one plastic type you handle' })
  @IsIn(PLASTIC_TYPES, { each: true })
  acceptedTypes!: PlasticType[];

  @IsNumber()
  @Min(1)
  @Max(200)
  serviceRadiusKm!: number;

  @IsNumber()
  @Min(10)
  @Max(1_000_000)
  capacityKg!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100_000)
  minLotKg?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  workingDays!: number[];

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

export class RegisterDto {
  @IsEmail({}, { message: 'Enter a valid email address' })
  email!: string;

  @IsString()
  @Length(8, 72, { message: 'Password must be 8 to 72 characters' })
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, { message: 'Password must contain a letter and a number' })
  password!: string;

  @IsIn(SELF_REGISTER_ROLES, { message: 'Role must be generator, collector or recycler' })
  role!: 'GENERATOR' | 'COLLECTOR' | 'RECYCLER';

  @IsString()
  @Length(2, 80)
  displayName!: string;

  @IsString()
  @Length(2, 120)
  orgName!: string;

  @IsString()
  @Length(2, 60)
  orgType!: string;

  @IsString()
  @Length(2, 40)
  areaId!: string;

  @IsString()
  @Length(3, 200)
  address!: string;

  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[+0-9 ()-]{6,20}$/, { message: 'Enter a valid phone number' })
  phone?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerProfileDto)
  profile?: PartnerProfileDto;
}

export class LoginDto {
  @IsEmail({}, { message: 'Enter a valid email address' })
  email!: string;

  @IsString()
  @Length(1, 72)
  password!: string;
}

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Length(2, 80)
  displayName?: string;

  @IsOptional()
  @IsString()
  @Length(2, 120)
  orgName?: string;

  @IsOptional()
  @IsString()
  @Length(3, 200)
  address?: string;

  @IsOptional()
  @IsString()
  @Length(2, 40)
  areaId?: string;

  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @IsString()
  @Matches(/^[+0-9 ()-]{6,20}$/, { message: 'Enter a valid phone number' })
  phone?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PartnerProfileDto)
  profile?: PartnerProfileDto;
}
