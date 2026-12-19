import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiAnalysis, AiAnalysisSchema } from './schemas/ai-analysis.schema';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: AiAnalysis.name, schema: AiAnalysisSchema }]),
  ],
  providers: [AiService],
  controllers: [AiController],
  exports: [AiService],
})
export class AiModule {}
