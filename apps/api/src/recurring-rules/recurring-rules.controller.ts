import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CursorQueryDto } from '../common/cursor-pagination';
import { ObjectIdPipe } from '../common/object-id';
import {
  CreateRecurringRuleDto,
  UpdateRecurringRuleDto,
} from './dto/recurring-rule.dto';
import { RecurringRulesService } from './recurring-rules.service';

@UseGuards(JwtAuthGuard)
@Controller('recurring-rules')
export class RecurringRulesController {
  constructor(private readonly rulesService: RecurringRulesService) {}

  @Get()
  findAll(
    @Query() query: CursorQueryDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.rulesService.findAllForUser(userId, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.rulesService.findOneForUser(id, userId);
  }

  @Post()
  create(
    @Body() dto: CreateRecurringRuleDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.rulesService.create(userId, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateRecurringRuleDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.rulesService.update(id, userId, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.rulesService.softDelete(id, userId);
  }
}
