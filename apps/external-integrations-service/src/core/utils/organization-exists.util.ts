import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { OrganizationServiceClient } from '@grpc/global-management/global_management';
import { safeGrpcCall } from '@grpc/wrapper-grpc.module';

/**
 * Refuses NOT_FOUND when global-management no longer knows the organization.
 *
 * Integration rows have no foreign key to the organizations table, so they can
 * outlive their organization; an operation on such a row must not run. Any
 * other failure of the check is propagated with its own gRPC status: an
 * organization that cannot be proven to exist is not treated as gone.
 */
export async function assertOrganizationExists(
  organizations: OrganizationServiceClient,
  organizationId: string,
): Promise<void> {
  try {
    await safeGrpcCall(organizations.get({ organizationId }));
  } catch (error: unknown) {
    const code =
      error instanceof RpcException
        ? (error.getError() as { code?: number }).code
        : undefined;
    if (code === status.NOT_FOUND) {
      throw new RpcException({
        message: 'Organization not found',
        code: status.NOT_FOUND,
      });
    }
    throw error;
  }
}
