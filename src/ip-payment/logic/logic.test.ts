// @ts-nocheck
declare global {
    var TemplateLogic: any;
    var EngineResponse: any;
    var InitResponse: any;
}
(global as any).TemplateLogic = class TemplateLogic<T, S = undefined> {
    async trigger(data: T, request: any, state?: S): Promise<any> { return {}; }
};
(global as any).EngineResponse = class EngineResponse<S> {};
(global as any).InitResponse = class InitResponse<S> {};

import IPPaymentLogic from './logic';
import { ITemplateModel, IPaymentRequest } from './generated/org.accordproject.ippayment@0.3.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('IPPaymentLogic', () => {
    let logic: IPPaymentLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new IPPaymentLogic();
        model = {
            $class: 'org.accordproject.ippayment@0.3.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            royaltyText: 'ten percent',
            royaltyRate: 10,
            sublicensingRoyaltyText: 'five percent',
            sublicensingRoyaltyRate: 5,
            paymentPeriod: {
                $class: 'org.accordproject.time@0.3.0.Duration',
                amount: 30,
                unit: 'days',
            },
            paymentPeriodWithPermission: {
                $class: 'org.accordproject.time@0.3.0.Duration',
                amount: 14,
                unit: 'days',
            },
        };
    });

    describe('trigger', () => {
        it('should count the payment period from the end of the quarter at the UTC offset', async () => {
            const request = {
                $class: 'org.accordproject.ippayment@0.3.0.PaymentRequest',
                netSaleRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
                sublicensingRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 500, currencyCode: 'USD' },
            } as any;
            const oneDay = { ...model, paymentPeriod: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 1, unit: 'days' } } as any;
            // 31 March in UTC, already 1 April at UTC+5:30, still 31 March at UTC-5
            const now = '2026-03-31T20:00:00.000Z';
            const dueBy = async (utcOffset: number) => (await logic.trigger(oneDay, request, undefined, now, utcOffset)).result.dueBy;
            expect(await dueBy(0)).toBe('2026-04-01T23:59:59.999Z');
            expect(await dueBy(330)).toBe('2026-07-01T18:29:59.999Z');
            expect(await dueBy(-300)).toBe('2026-04-02T04:59:59.999Z');
            // The last quarter ends in the same year
            const inQ4 = await logic.trigger(oneDay, request, undefined, '2026-11-05T00:00:00.000Z', 0);
            expect(inQ4.result.dueBy).toBe('2027-01-01T23:59:59.999Z');
        });

        it('should calculate total royalties correctly', async () => {
            const request: IPaymentRequest = {
                $class: 'org.accordproject.ippayment@0.3.0.PaymentRequest',
                $timestamp: new Date(),
                netSaleRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
                sublicensingRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 200, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);
            // 10% of 1000 + 5% of 200 = 100 + 10 = 110
            expect(result.result.totalAmount.doubleValue).toBe(110);
            expect(result.result.totalAmount.currencyCode).toBe('USD');
        });

        it('should use paymentPeriod when no permission date', async () => {
            const request: IPaymentRequest = {
                $class: 'org.accordproject.ippayment@0.3.0.PaymentRequest',
                $timestamp: new Date(),
                netSaleRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
                sublicensingRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 0, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);
            expect(new Date(result.result.dueBy).toString()).not.toBe('Invalid Date');
            expect(result.result.$class).toBe('org.accordproject.ippayment@0.3.0.PayOut');
        });

        it('should use paymentPeriodWithPermission when permission date is given', async () => {
            const permissionDate = new Date('2025-01-01T00:00:00Z');
            const request: IPaymentRequest = {
                $class: 'org.accordproject.ippayment@0.3.0.PaymentRequest',
                $timestamp: new Date(),
                netSaleRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 500, currencyCode: 'USD' },
                sublicensingRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 100, currencyCode: 'USD' },
                permissionGrantedBy: permissionDate,
            };
            const result = await logic.trigger(model, request, undefined, hostTime(), 0);
            const expectedDue = new Date(permissionDate);
            expectedDue.setDate(expectedDue.getDate() + 14);
            expect(result.result.dueBy).toBe(expectedDue.toISOString());
        });

        it('should reject revenue amounts in different currencies', async () => {
            const request: IPaymentRequest = {
                $class: 'org.accordproject.ippayment@0.3.0.PaymentRequest',
                $timestamp: new Date(),
                netSaleRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 500, currencyCode: 'USD' },
                sublicensingRevenue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 100, currencyCode: 'EUR' },
            };
            await expect(logic.trigger(model, request, undefined, hostTime(), 0)).rejects.toThrow('same currency');
        });
    });
});
