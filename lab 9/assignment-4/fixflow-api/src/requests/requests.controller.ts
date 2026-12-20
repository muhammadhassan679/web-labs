import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { LifecycleTraceInterceptor } from '../common/interceptors/lifecycle-trace.interceptor';
import { PositiveIntPipe } from '../common/pipes/positive-int.pipe';
import { AuthenticatedUser } from '../common/types/authenticated-user.type';
import { AssignRequestDto } from './dto/assign-request.dto';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { CreateRequestDto } from './dto/create-request.dto';
import { ListRequestsQueryDto } from './dto/list-requests-query.dto';
import { ReopenRequestDto } from './dto/reopen-request.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';
import { RequestsService } from './requests.service';

@Controller('requests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RequestsController {
  private readonly logger = new Logger(RequestsController.name);

  constructor(private readonly requestsService: RequestsService) {}

  // Instrumented protected route for lifecycle evidence (Middleware -> Guard -> Interceptor -> Pipe -> Controller/Service)
  @Post()
  @Roles(Role.REQUESTER)
  @UseInterceptors(LifecycleTraceInterceptor)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRequestDto,
    @Req() req: { requestId?: string },
  ) {
    this.logger.log(
      `[Controller:Requests#create] Executing handler for user #${user.sub} requestId=${req.requestId ?? 'unknown'}`,
    );
    return this.requestsService.create(user, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRequestsQueryDto,
  ) {
    return this.requestsService.findAll(user, query);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
  ) {
    return this.requestsService.findOne(user, id);
  }

  @Patch(':id')
  @Roles(Role.REQUESTER)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: UpdateRequestDto,
  ) {
    return this.requestsService.update(user, id, dto);
  }

  @Post(':id/cancel')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
  ) {
    return this.requestsService.cancel(user, id);
  }

  @Post(':id/assign')
  @Roles(Role.DISPATCHER)
  @HttpCode(HttpStatus.OK)
  assign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: AssignRequestDto,
  ) {
    return this.requestsService.assign(user, id, dto);
  }

  @Post(':id/start')
  @Roles(Role.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
  ) {
    return this.requestsService.start(user, id);
  }

  @Post(':id/resolve')
  @Roles(Role.TECHNICIAN)
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ResolveRequestDto,
  ) {
    return this.requestsService.resolve(user, id, dto);
  }

  @Post(':id/close')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  close(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
  ) {
    return this.requestsService.close(user, id);
  }

  @Post(':id/reopen')
  @Roles(Role.REQUESTER)
  @HttpCode(HttpStatus.OK)
  reopen(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ReopenRequestDto,
  ) {
    return this.requestsService.reopen(user, id, dto);
  }

  @Post(':id/feedback')
  @Roles(Role.REQUESTER)
  submitFeedback(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: CreateFeedbackDto,
  ) {
    return this.requestsService.submitFeedback(user, id, dto);
  }
}
