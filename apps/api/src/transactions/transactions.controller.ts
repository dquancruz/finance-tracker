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
import { ObjectIdPipe } from '../common/object-id';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { QueryTransactionDto } from './dto/query-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { TransactionsService } from './transactions.service';

@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  findAll(
    @Query() query: QueryTransactionDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.transactionsService.findAllForUser(userId, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.transactionsService.findOneForUser(id, userId);
  }

  @Post()
  create(
    @Body() dto: CreateTransactionDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.transactionsService.create(userId, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateTransactionDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.transactionsService.update(id, userId, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.transactionsService.softDelete(id, userId);
  }
}
