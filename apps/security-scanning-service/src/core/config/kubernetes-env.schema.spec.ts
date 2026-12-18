import { validationSchema } from './validation.schema';

// KUBERNETES_ENV=in-cluster (kubernete.service.ts): the service drives the
// cluster it runs in with its own ServiceAccount, and pulls the scanner images
// from SCAN_IMAGE_REGISTRY like kubeconfig does, so it needs that registry.
describe('KUBERNETES_ENV validation', () => {
  const cloud = {
    GRPC_URL_GLOBAL_MANAGEMENT_SERVICE: 'x',
    GRPC_URL_SECURITY_SCANNING_SERVICE: 'x',
    GRPC_URL_FILE_MANAGEMENT_SERVICE: 'x',
    GRPC_URL_AGENT_SERVICE: 'x',
    ALLOWED_SCAN_IPS: '10.0.0.0/8',
    GCR_NAME: 'gcr.invalid',
    GCP_BUCKET_NAME: 'bucket',
    OTEL_DISABLED: 'true',
  };

  it('accepts in-cluster with a scanner image registry', () => {
    const { error } = validationSchema.validate({
      ...cloud,
      KUBERNETES_ENV: 'in-cluster',
      SCAN_IMAGE_REGISTRY: 'registry.example/',
    });
    expect(error).toBeUndefined();
  });

  it('requires SCAN_IMAGE_REGISTRY in-cluster', () => {
    const { error } = validationSchema.validate({
      ...cloud,
      KUBERNETES_ENV: 'in-cluster',
    });
    expect(error?.message).toContain('"SCAN_IMAGE_REGISTRY" is required');
  });

  it('refuses an unknown mode', () => {
    const { error } = validationSchema.validate({
      ...cloud,
      KUBERNETES_ENV: 'incluster',
    });
    expect(error?.message).toContain('"KUBERNETES_ENV" must be one of');
  });
});
