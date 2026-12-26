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

import LateDeliveryAndPenaltyOptionalLogic from './logic';
import { ITemplateModel, ILateDeliveryAndPenaltyRequest } from './generated/org.accordproject.latedeliveryandpenaltyoptional@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('LateDeliveryAndPenaltyOptionalLogic', () => {
    let logic: LateDeliveryAndPenaltyOptionalLogic;
    let model: ITemplateModel;
    let pastDate: Date;

    beforeEach(() => {
        logic = new LateDeliveryAndPenaltyOptionalLogic();
        pastDate = new Date();
        pastDate.setDate(pastDate.getDate() - 14);
        model = {
            $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.TemplateModel',
            $identifier: 'test-id',
            clauseId: 'test-id',
            buyer: 'Alice',
            seller: 'Bob',
            forceMajeure: { $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.Distance', miles: 100 },
            penaltyDuration: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 7, unit: 'days' },
            penaltyPercentage: 10.5,
            capPercentage: 55,
            termination: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 60, unit: 'days' },
            fractionalPart: 'days',
        };
    });

    describe('trigger', () => {
        it('should return penalty=0 and buyerMayTerminate=true when both contract and request have force majeure set', async () => {
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: { $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.Distance', miles: 50 },
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBe(0);
            expect(result.result.penalty.currencyCode).toBe('USD');
            expect(result.result.buyerMayTerminate).toBe(true);
            expect(result.events).toHaveLength(0);
        });

        it('should calculate penalty when contract has no force majeure', async () => {
            const modelNoFM = { ...model, forceMajeure: null };
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: { $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.Distance', miles: 50 },
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(modelNoFM, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBeGreaterThan(0);
            expect(result.events).toHaveLength(1);
        });

        it('should calculate penalty when request has no force majeure', async () => {
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: null,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(model, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBeGreaterThan(0);
            expect(result.events).toHaveLength(1);
        });

        it('should calculate penalty when neither contract nor request has force majeure', async () => {
            const modelNoFM = { ...model, forceMajeure: null };
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: null,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(modelNoFM, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBeGreaterThan(0);
            expect(result.events).toHaveLength(1);
        });

        it('should cap penalty at capPercentage of goodsValue', async () => {
            const modelHighPenalty = {
                ...model,
                forceMajeure: null,
                penaltyPercentage: 999,
                capPercentage: 55,
            };
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: null,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(modelHighPenalty, request, undefined, hostTime());
            expect(result.result.penalty.doubleValue).toBeLessThanOrEqual(1000 * 0.55);
        });

        it('should set buyerMayTerminate=true when delay exceeds termination threshold', async () => {
            const veryPastDate = new Date();
            veryPastDate.setDate(veryPastDate.getDate() - 100);
            const modelShortTermination = { ...model, forceMajeure: null, termination: { $class: 'org.accordproject.time@0.3.0.Duration', amount: 30, unit: 'days' } };
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: null,
                agreedDelivery: veryPastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(modelShortTermination, request, undefined, hostTime());
            expect(result.result.buyerMayTerminate).toBe(true);
        });

        it('should throw if agreed delivery is in the future', async () => {
            const futureDate = new Date();
            futureDate.setFullYear(futureDate.getFullYear() + 1);
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: null,
                agreedDelivery: futureDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            await expect(logic.trigger(model, request, undefined, hostTime())).rejects.toThrow('Cannot exercise late delivery before delivery date');
        });

        it('should emit a PaymentObligationEvent with correct fields', async () => {
            const modelNoFM = { ...model, forceMajeure: null };
            const request: ILateDeliveryAndPenaltyRequest = {
                $class: 'org.accordproject.latedeliveryandpenaltyoptional@0.2.0.LateDeliveryAndPenaltyRequest',
                $timestamp: new Date(),
                forceMajeure: null,
                agreedDelivery: pastDate,
                goodsValue: { $class: 'org.accordproject.money@0.3.0.MonetaryAmount', doubleValue: 1000, currencyCode: 'USD' },
            };
            const result = await logic.trigger(modelNoFM, request, undefined, hostTime());
            expect(result.events).toHaveLength(1);
            const event = result.events[0] as any;
            expect(event.$class).toBe('org.accordproject.latedeliveryandpenaltyoptional@0.2.0.PaymentObligationEvent');
            expect(event.amount).toEqual(result.result.penalty);
            expect(event.amount.currencyCode).toBe('USD');
            expect(event.description).toContain('Bob');
            expect(event.description).toContain('Alice');
        });
    });
});
