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
import { SummaryQueryDto } from '../analytics/dto/query-analytics.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CursorQueryDto } from '../common/cursor-pagination';
import { ObjectIdPipe } from '../common/object-id';
import { DebtSummaryService } from './debt-summary.service';
import { DebtsService } from './debts.service';
import {
  CreateDebtDto,
  PayDebtDto,
  UnpayDebtDto,
  UpdateDebtDto,
} from './dto/debt.dto';

@UseGuards(JwtAuthGuard)
@Controller('debts')
export class DebtsController {
  constructor(
    private readonly debtsService: DebtsService,
    private readonly summaryService: DebtSummaryService,
  ) {}

  @Get()
  findAll(
    @Query() query: CursorQueryDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.debtsService.findAllForUser(userId, query);
  }

  // before ':id', which would otherwise take it
  @Get('summary')
  summary(
    @Query() query: SummaryQueryDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.summaryService.summarize(userId, query.displayCurrency);
  }

  @Get(':id')
  findOne(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.debtsService.findOneForUser(id, userId);
  }

  @Post()
  create(@Body() dto: CreateDebtDto, @CurrentUser('userId') userId: string) {
    return this.debtsService.create(userId, dto);
  }

  @Post(':id/pay')
  pay(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: PayDebtDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.debtsService.pay(id, userId, dto);
  }

  @Post(':id/unpay')
  unpay(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UnpayDebtDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.debtsService.unpay(id, userId, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateDebtDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.debtsService.update(id, userId, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.debtsService.softDelete(id, userId);
  }
}
