import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';

export interface LogStreamPayload {
  tenantId: string;
  step: string;
  stream: 'stdout' | 'stderr' | 'system';
  message: string;
  timestamp: string;
}

export interface StatusStreamPayload {
  tenantId: string;
  status: string;
  progress: number;
  currentStep: string;
  message?: string;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class TerminalGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(TerminalGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Client connected to WebSocket: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected from WebSocket: ${client.id}`);
  }

  @SubscribeMessage('tenant:subscribe')
  handleSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() tenantId: string,
  ) {
    const room = `tenant:${tenantId}`;
    client.join(room);
    this.logger.log(`Client ${client.id} joined room ${room}`);
    return { event: 'subscribed', room };
  }

  @SubscribeMessage('tenant:unsubscribe')
  handleUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() tenantId: string,
  ) {
    const room = `tenant:${tenantId}`;
    client.leave(room);
    this.logger.log(`Client ${client.id} left room ${room}`);
    return { event: 'unsubscribed', room };
  }

  emitLog(tenantId: string, payload: LogStreamPayload) {
    if (this.server) {
      this.server.to(`tenant:${tenantId}`).emit('log:stream', payload);
      // Also emit to global log channel for dashboard observers
      this.server.emit('global:log', payload);
    }
  }

  emitStatus(tenantId: string, payload: StatusStreamPayload) {
    if (this.server) {
      this.server.to(`tenant:${tenantId}`).emit('tenant:status', payload);
      this.server.emit('global:tenant:status', payload);
    }
  }
}

