// @ts-nocheck - Suppress type checking for runtime mocks
declare global {
    var TemplateLogic: any;
}

// Mock runtime globals BEFORE importing logic
(global as any).TemplateLogic = class TemplateLogic<T> {
    async trigger(data: T, request: any): Promise<any> { return {}; }
};

// Import AFTER mocks are set up
import RentalDepositLogic from './logic';
import { ITemplateModel, IProperyInspection } from './generated/org.accordproject.rentaldeposit@0.2.0';

const NS = 'org.accordproject.rentaldeposit@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('RentalDepositLogic', () => {
    let logic: RentalDepositLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new RentalDepositLogic();
        model = {
            $class: `${NS}.TemplateModel`,
            $identifier: 'test-id',
            clauseId: 'test-id',
            tenant: 'Alice',
            landlord: 'Bob',
            depositAmount: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 2500.0, currencyCode: 'USD' },
            tenantDepositRestorationPeriod: '30 days',
            monthlyBaseRentMultiple: 2.0,
            applicableLaw: 'California Civil Code',
            statute: '§1950.5',
            bankName: 'First National Bank',
            landlordDepositReturnPeriod: '21 days',
            exhibit: 'Exhibit A'
        };
    });

    describe('trigger', () => {
        it('should return full deposit when no penalties', async () => {
            const request: IProperyInspection = {
                $class: `${NS}.ProperyInspection`,
                $timestamp: new Date(),
                penalties: []
            };
            const result = await logic.trigger(model, request, undefined, hostTime());

            expect(result.result).toHaveProperty('$class', `${NS}.PropertyInspectionResponse`);
            expect(result.result.balance.doubleValue).toBe(2500.0);
            expect(result.result.balance.currencyCode).toBe('USD');
            expect(result.events).toHaveLength(1);
        });

        it('should deduct penalties from deposit', async () => {
            const request: IProperyInspection = {
                $class: `${NS}.ProperyInspection`,
                $timestamp: new Date(),
                penalties: [
                    {
                        $class: `${NS}.Penalty`,
                        description: 'Cleaning carpets',
                        amount: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000.0, currencyCode: 'USD' }
                    },
                    {
                        $class: `${NS}.Penalty`,
                        description: 'Pet damage',
                        amount: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 450.0, currencyCode: 'USD' }
                    }
                ]
            };
            const result = await logic.trigger(model, request, undefined, hostTime());

            expect(result.result.balance.doubleValue).toBe(1050.0);
        });

        it('should emit a payment event', async () => {
            const request: IProperyInspection = {
                $class: `${NS}.ProperyInspection`,
                $timestamp: new Date(),
                penalties: [
                    {
                        $class: `${NS}.Penalty`,
                        description: 'Damage',
                        amount: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 500.0, currencyCode: 'USD' }
                    }
                ]
            };
            const result = await logic.trigger(model, request, undefined, hostTime());

            expect(result.events).toHaveLength(1);
            expect((result.events[0] as any).amount.doubleValue).toBe(2000.0);
            expect((result.events[0] as any).amount.currencyCode).toBe('USD');
        });
    });
});
