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

import LateInvoiceWithPaymentLogic from './logic';
import { ITemplateModel, ILateInvoiceRequest } from './generated/org.accordproject.lateinvoicewithpayment@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('LateInvoiceWithPaymentLogic', () => {
    let logic: LateInvoiceWithPaymentLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new LateInvoiceWithPaymentLogic();
        model = {
            $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            purchaser: 'Alice',
            supplier: 'Bob',
            maximumDelay: {
                $class: 'org.accordproject.time@0.3.0.Duration',
                amount: 30,
                unit: 'days',
            },
        };
    });

    describe('trigger', () => {
        it('should count the maximum delay in 24-hour days, whatever the time zone of the host', async () => {
            const twoDays = { ...model, maximumDelay: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 2, unit: 'days' } } as any;
            // The clocks go forward in New York on 8 March 2026
            const request = { $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.LateInvoiceRequest', invoiceDue: '2026-03-07T12:00:00.000Z', amountDue: 1000 } as any;
            const previousTimeZone = process.env.TZ;
            process.env.TZ = 'America/New_York';
            try {
                const at = async (now: string) => (await logic.trigger(twoDays, request, undefined, now)).result.paymentRequired;
                expect(await at('2026-03-09T11:59:59.000Z')).toBe(true);
                expect(await at('2026-03-09T12:00:00.000Z')).toBe(false);
            } finally {
                if (previousTimeZone === undefined) { delete process.env.TZ; } else { process.env.TZ = previousTimeZone; }
            }
        });

        it('should require payment when invoice is not late', async () => {
            // Invoice due far in the future (not late)
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            const request: ILateInvoiceRequest = {
                $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.LateInvoiceRequest',
                $timestamp: new Date(),
                invoiceDue: futureDate,
                amountDue: 1000,
                currencyCode: 'USD',
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.paymentRequired).toBe(true);
            expect(result.events).toHaveLength(1);
            const event = result.events[0] as any;
            expect(event.$class).toBe('org.accordproject.lateinvoicewithpayment@0.2.0.PaymentObligationEvent');
            expect(event.amount).toBe(1000);
        });

        it('should not require payment when invoice is past the maximum delay', async () => {
            // Invoice was due 60 days ago (past the 30-day maximum delay)
            const pastDate = new Date();
            pastDate.setDate(pastDate.getDate() - 60);
            const request: ILateInvoiceRequest = {
                $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.LateInvoiceRequest',
                $timestamp: new Date(),
                invoiceDue: pastDate,
                amountDue: 1000,
                currencyCode: 'USD',
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.paymentRequired).toBe(false);
            expect(result.events).toHaveLength(0);
        });

        it('should include purchaser and supplier in event description', async () => {
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            const request: ILateInvoiceRequest = {
                $class: 'org.accordproject.lateinvoicewithpayment@0.2.0.LateInvoiceRequest',
                $timestamp: new Date(),
                invoiceDue: futureDate,
                amountDue: 500,
                currencyCode: 'EUR',
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            const event = result.events[0] as any;
            expect(event.description).toContain('Alice');
            expect(event.description).toContain('Bob');
        });
    });
});
