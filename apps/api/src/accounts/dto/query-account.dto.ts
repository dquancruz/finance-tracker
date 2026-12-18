import { IsIn, IsOptional } from 'class-validator';
import { CursorQueryDto } from '../../common/cursor-pagination';

export class QueryAccountDto extends CursorQueryDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  includeArchived?: 'true' | 'false';
}
