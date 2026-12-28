import { describe, it, expect } from 'vitest';
import { checkHalalComplianceForSale } from './halal-checker';

describe('Halal Compliance Checker', () => {
  it('should allow sale of non-halal certified products', () => {
    const result = checkHalalComplianceForSale({
      sku: 'TEST-001',
      isHalalCertified: false,
    });
    expect(result.isValid).toBe(true);
  });

  it('should block sale of expired halal certificate', () => {
    const result = checkHalalComplianceForSale({
      sku: 'TEST-002',
      isHalalCertified: true,
      halalExpiryDate: new Date('2020-01-01'),
    });
    expect(result.isValid).toBe(false);
    expect(result.severity).toBe('BLOCK');
  });

  it('should allow sale of valid halal certificate', () => {
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 1);
    const result = checkHalalComplianceForSale({
      sku: 'TEST-003',
      isHalalCertified: true,
      halalExpiryDate: futureDate,
    });
    expect(result.isValid).toBe(true);
  });
});
