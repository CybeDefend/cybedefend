import { Module } from '@nestjs/common';
import { GrpcModule } from '../../core/grpc/grpc.module';
import { SecurityContextCacheService } from './security-context-cache.service';

/**
 * The one SecurityContextCacheService of a Nest context. Every module that
 * scores with a project's security context imports this module instead of
 * providing the cache itself, so the invalidation `notifySecurityContextUpdated`
 * makes reaches all of them.
 */
@Module({
  imports: [GrpcModule.register()],
  providers: [SecurityContextCacheService],
  exports: [SecurityContextCacheService],
})
export class SecurityContextModule {}
