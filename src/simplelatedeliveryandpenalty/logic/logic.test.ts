// @ts-nocheck
// Mock runtime globals BEFORE importing logic
(global as any).TemplateLogic = class TemplateLogic<T, S = undefined> {
    async trigger(data: T, request: any, state?: S): Promise<any> { return {}; }
};
(global as any).EngineResponse = class EngineResponse<S> {};
(global as any).InitResponse = class InitResponse<S> {};

import SimpleLateDeliveryAndPenaltyLogic from './logic';
import { ITemplateModel, ISimpleLateDeliveryAndPenaltyRequest } from './generated/org.accordproject.simplelatedeliveryandpenalty@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('SimpleLateDeliveryAndPenaltyLogic', () => {
    let logic: SimpleLateDeliveryAndPenaltyLogic;
    let model: ITemplateModel;

    beforeEach(() => {
        logic = new SimpleLateDeliveryAndPenaltyLogic();
        model = {
            $class: 'org.accordproject.simplelatedeliveryandpenalty@0.2.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            buyer: 'Alice',
            seller: 'Bob',
            penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 7, unit: 'days' },
            penaltyPercentage: 10.5,
            capPercentage: 55,
            maximumDelay: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 14, unit: 'days' },
        };
    });

    describe('trigger', () => {
        it('should calculate penalty based on current time', async () => {
            const pastDate = new Date();
            pastDate.setDate(pastDate.getDate() - 14); // 14 days ago
            const request: ISimpleLateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.simplelatedeliveryandpenalty@0.2.0.SimpleLateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBeGreaterThan(0);
            expect(result.result.penalty.currencyCode).toBe('USD');
            expect(result.events).toHaveLength(1);
        });

        it('should throw if agreed delivery is in the future', async () => {
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            const request: ISimpleLateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.simplelatedeliveryandpenalty@0.2.0.SimpleLateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                agreedDelivery: futureDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            await expect(logic.trigger(model, request, undefined, hostTime())).rejects.toThrow();
        });
    });
});
