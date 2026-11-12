import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser, Roles } from '../common/auth.decorators';
import { Actor } from '../common/domain';
import { ClassificationService } from './classification.service';

const MAX_BYTES = 8 * 1024 * 1024;
const classifyLimit = () => Number(process.env.RATE_CLASSIFY_PER_MIN ?? 12);

@Controller('api')
export class ClassificationController {
  constructor(private readonly svc: ClassificationService) {}

  @Get('classifications/status')
  status() {
    return this.svc.status();
  }

  @Roles('GENERATOR')
  @Throttle({ default: { limit: classifyLimit, ttl: 60_000 } })
  @Post('classifications')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MAX_BYTES, files: 1 } }))
  classify(@CurrentUser() actor: Actor, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Attach a photo in the "image" field');
    return this.svc.classify(actor, file.buffer);
  }

  @Get('classifications/:id')
  get(@CurrentUser() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.get(actor, id);
  }

  @Get('images/:classificationId')
  async image(@CurrentUser() actor: Actor, @Param('classificationId', ParseUUIDPipe) id: string, @Res() res: Response) {
    const p = await this.svc.imagePath(actor, id);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('Content-Type', 'image/jpeg');
    res.sendFile(p);
  }
}
