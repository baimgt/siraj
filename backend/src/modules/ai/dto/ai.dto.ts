import { IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class TabayyunAnalyzeDto {
  @IsOptional()
  @IsString()
  @MaxLength(280)
  headline?: string;

  @IsString()
  @MinLength(15, { message: 'Teks berita/informasi minimal 15 karakter untuk dianalisis.' })
  @MaxLength(4000, { message: 'Ukuran teks dibatasi maksimal 4000 karakter.' })
  content!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  sourceUrl?: string;
}

export class DigitalAkhlakAnalyzeDto {
  @IsString()
  @MinLength(3, { message: 'Kalimat minimal 3 karakter.' })
  @MaxLength(2000, { message: 'Ukuran kalimat dibatasi maksimal 2000 karakter.' })
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  context?: string;
}

export class AiChatDto {
  @IsString()
  @MinLength(2, { message: 'Pesan minimal 2 karakter.' })
  @MaxLength(2000, { message: 'Pesan dibatasi maksimal 2000 karakter.' })
  message!: string;

  @IsOptional()
  @IsIn(['islamic_qa', 'tabayyun', 'akhlak', 'quran'])
  mode?: 'islamic_qa' | 'tabayyun' | 'akhlak' | 'quran';

  @IsOptional()
  @IsArray()
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}
