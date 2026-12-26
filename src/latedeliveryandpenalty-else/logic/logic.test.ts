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

import LateDeliveryAndPenaltyElseLogic from './logic';
import { ITemplateModel, ILateDeliveryAndPenaltyRequest } from './generated/org.accordproject.latedeliveryandpenaltyelse@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('LateDeliveryAndPenaltyElseLogic', () => {
    let logic: LateDeliveryAndPenaltyElseLogic;
    let model: ITemplateModel;
    let pastDate: Date;

    beforeEach(() => {
        logic = new LateDeliveryAndPenaltyElseLogic();
        pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 14);
        model = {
            $class: 'org.accordproject.latedeliveryandpenaltyelse@0.2.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            buyer: 'Alice',
            seller: 'Bob',
            forceMajeure: true,
            penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 7, unit: 'days' },
            penaltyPercentage: 10.5,
            capPercentage: 55,
            termination: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 60, unit: 'days' },
            fractionalPart: 'days',
        };
    });

    describe('trigger', () => {
        it('should return penalty=0 and buyerMayTerminate=true when force majeure applies to both', async () => {
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyelse@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: true,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBe(0);
            expect(result.result.penalty.currencyCode).toBe('USD');
            expect(result.result.buyerMayTerminate).toBe(true);
        });

        it('should calculate penalty when no force majeure', async () => {
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyelse@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: false,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBeGreaterThan(0);
            expect(result.events).toHaveLength(1);
        });

        it('should throw if agreed delivery is in the future', async () => {
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyelse@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: false,
                agreedDelivery: futureDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            await expect(logic.trigger(model, request, undefined, hostTime())).rejects.toThrow();
        });
    });
});
