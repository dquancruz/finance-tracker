import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SimulateInstallmentDto } from './dto/simulate-installment.dto';
import { SimulationsService } from './simulations.service';

@UseGuards(JwtAuthGuard)
@Controller('simulations')
export class SimulationsController {
  constructor(private readonly simulationsService: SimulationsService) {}

  // 200: nothing is created
  @Post('installment')
  @HttpCode(200)
  installment(
    @Body() dto: SimulateInstallmentDto,
    @CurrentUser('userId') userId: string,
  ) {
    return this.simulationsService.installment(userId, dto);
  }
}
