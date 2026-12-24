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
import { CreateGoalDto, UpdateGoalDto } from './dto/goal.dto';
import { GoalsService } from './goals.service';

@UseGuards(JwtAuthGuard)
@Controller('goals')
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  findAll(
    @Query() query: CursorQueryDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.goalsService.findAllForUser(userId, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.goalsService.findOneForUser(id, userId);
  }

  @Get(':id/projection')
  projection(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.goalsService.project(id, userId);
  }

  @Post()
  create(@Body() dto: CreateGoalDto, @CurrentUser('userId') userId: string) {
    return this.goalsService.create(userId, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ObjectIdPipe) id: string,
    @Body() dto: UpdateGoalDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.goalsService.update(id, userId, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ObjectIdPipe) id: string,
    @CurrentUser('userId') userId: string,
  ) {
    return this.goalsService.softDelete(id, userId);
  }
}
