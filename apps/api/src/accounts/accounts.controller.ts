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
import { AccountsService } from './accounts.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { QueryAccountDto } from './dto/query-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@UseGuards(JwtAuthGuard)
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  findAll(
    @Query() query: QueryAccountDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.accountsService.findAllForUser(userId, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.accountsService.findOneForUser(id, userId);
  }

  @Post()
  create(@Body() dto: CreateAccountDto, @CurrentUser('userId') userId: string) {
    return this.accountsService.create(userId, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateAccountDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.accountsService.update(id, userId, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.accountsService.softDelete(id, userId);
  }
}
