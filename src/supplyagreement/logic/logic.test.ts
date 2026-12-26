// @ts-nocheck - Suppress type checking for runtime mocks
// Mock runtime globals BEFORE importing logic
(global as any).TemplateLogic = class TemplateLogic<T, S> {
    async init(data: T): Promise<any> { return { state: {} }; }
    async trigger(data: T, request: any, state: S): Promise<any> { return {}; }
};
(global as any).EngineResponse = class EngineResponse<S> {};
(global as any).InitResponse = class InitResponse<S> {};

import SupplyAgreementLogic from './logic';
import {
    ITemplateModel,
    IAgreementState,
    IForecastRequest,
    IPurchaseRequest,
    IDeliveryRequest,
} from './generated/org.accordproject.supplyagreement@0.2.0';

// The engine passes the time of the request to the logic as an ISO 8601 string
const hostTime = () => new Date().toISOString();

describe('SupplyAgreementLogic', () => {
    let logic: SupplyAgreementLogic;
    let model: ITemplateModel;
    let initialState: IAgreementState;

    beforeEach(() => {
        logic = new SupplyAgreementLogic();
        model = {
            $class: 'org.accordproject.supplyagreement@0.2.0.TemplateModel',
            $identifier: 'test-clause-id',
            clauseId: 'test-clause-id',
            effectiveDate: new Date('2010-01-01T00:00:00Z'),
            supplier: 'Acme Corp',
            buyer: 'Buyer Inc',
            shortDescriptionOfTheProducts: 'Widgets',
            noticeWindow: 2,
            cancellationWindow: 10,
            minimumPercentage: 80.0,
            deliverables: 'Widgets',
            deliveryWindow: 14,
            deliveryAttachment: 'Annex A',
            inspectionWindow: 5,
            acceptanceAttachment: 'Annex B',
            priceUpdateWindow: 15,
            accountNumber: '123456789',
            routingNumnber: '987654321',
            termYears: 2,
            renewalYears: 1,
            renewalWindow: 30,
            governingState: 'California',
            venueState: 'California',
        };
        initialState = {
            $class: 'org.accordproject.supplyagreement@0.2.0.AgreementState',
            $identifier: 'test-clause-id',
            purchaseObligation: undefined,
            deliveryObligation: undefined,
            paymentObligation: undefined,
        };
    });

    describe('init', () => {
        it('should initialise state with no obligations', async () => {
            const result = await logic.init(model);
            expect(result.state).toMatchObject({
                $class: 'org.accordproject.supplyagreement@0.2.0.AgreementState',
                $identifier: 'test-clause-id',
            });
            expect(result.state.purchaseObligation).toBeUndefined();
            expect(result.state.deliveryObligation).toBeUndefined();
            expect(result.state.paymentObligation).toBeUndefined();
        });
    });

    describe('trigger - demandForecast', () => {
        it('should take the year and quarter from the time of the request, at the UTC offset', async () => {
            const request = { $class: 'org.accordproject.supplyagreement@0.2.0.ForecastRequest', supplyForecast: 1000 } as any;
            const at = async (utcOffset: number) =>
                (await logic.trigger(model, request, initialState, '2025-12-31T20:00:00.000Z', utcOffset)).state.purchaseObligation;
            expect(await at(0)).toMatchObject({ year: 2025, quarter: 4 });
            expect(await at(330)).toMatchObject({ year: 2026, quarter: 1 });
        });

        it('should set a purchase obligation based on forecast', async () => {
            const request: IForecastRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.ForecastRequest',
                $identifier: 'req-1',
                $timestamp: new Date(),
                supplyForecast: 1000,
            };
            const result = await logic.trigger(model, request, initialState, hostTime(), 0);

            expect(result.result.$class).toBe('org.accordproject.supplyagreement@0.2.0.ForecastResponse');
            expect(result.state.purchaseObligation).toBeDefined();
            expect(result.state.purchaseObligation.requiredPurchase).toBe(800);
            expect(result.state.purchaseObligation.party).toBe('Buyer Inc');
            expect(result.state.deliveryObligation).toBeUndefined();
            expect(result.events).toHaveLength(1);
            expect(result.events[0].$class).toBe('org.accordproject.supplyagreement@0.2.0.PurchaseObligationEvent');
        });

        it('should throw if effectiveDate is in the future', async () => {
            const futureModel = { ...model, effectiveDate: new Date('2099-01-01T00:00:00Z') };
            const request: IForecastRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.ForecastRequest',
                $identifier: 'req-1',
                $timestamp: new Date(),
                supplyForecast: 1000,
            };
            await expect(logic.trigger(futureModel, request, initialState, hostTime(), 0))
                .rejects.toThrow('Forecast was received before the effective date');
        });

        it('should throw if effectiveDate is in the future, given as the ISO string the engine passes', async () => {
            const futureModel = { ...model, effectiveDate: '2099-01-01T00:00:00Z' };
            const request: IForecastRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.ForecastRequest',
                $identifier: 'req-1',
                $timestamp: new Date().toISOString(),
                supplyForecast: 1000,
            };
            await expect(logic.trigger(futureModel, request, initialState, hostTime(), 0))
                .rejects.toThrow('Forecast was received before the effective date');
        });
    });

    describe('trigger - purchase', () => {
        it('should set a delivery obligation from purchase order', async () => {
            const stateWithPurchase: IAgreementState = {
                ...initialState,
                purchaseObligation: {
                    $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseObligationData',
                    party: 'Buyer Inc',
                    requiredPurchase: 800,
                    year: 2024,
                    quarter: 1,
                },
            };

            const request: IPurchaseRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseRequest',
                $identifier: 'req-2',
                $timestamp: new Date(),
                purchaseOrder: {
                    $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseOrder',
                    products: [
                        {
                            $class: 'org.accordproject.supplyagreement@0.2.0.Product',
                            partNumber: 'P001',
                            name: 'Widget A',
                            quantity: 100,
                            unitPrice: {
                                $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                                doubleValue: 10.0,
                                currencyCode: 'USD',
                            },
                        }
                    ],
                    deliveryLocation: 'Warehouse 1',
                    deliveryDate: new Date('2024-06-01T00:00:00Z'),
                },
            };

            const result = await logic.trigger(model, request, stateWithPurchase, hostTime(), 0);
            expect(result.result.$class).toBe('org.accordproject.supplyagreement@0.2.0.PurchaseResponse');
            expect(result.state.deliveryObligation).toBeDefined();
            expect(result.state.purchaseObligation).toBeUndefined();
            expect(result.events).toHaveLength(1);
            expect(result.events[0].$class).toBe('org.accordproject.supplyagreement@0.2.0.DeliveryObligationEvent');
        });

        it('should throw if no purchase obligation exists', async () => {
            const request: IPurchaseRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseRequest',
                $identifier: 'req-2',
                $timestamp: new Date(),
                purchaseOrder: {
                    $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseOrder',
                    products: [],
                    deliveryLocation: 'Warehouse 1',
                    deliveryDate: new Date('2024-06-01T00:00:00Z'),
                },
            };
            await expect(logic.trigger(model, request, initialState, hostTime(), 0))
                .rejects.toThrow('Cannot purchase without having submitted a demand forecast');
        });
    });

    describe('trigger - delivery', () => {
        it('should set a payment obligation from delivery', async () => {
            const stateWithDelivery: IAgreementState = {
                ...initialState,
                deliveryObligation: {
                    $class: 'org.accordproject.supplyagreement@0.2.0.DeliveryObligationData',
                    party: 'Acme Corp',
                    expectedDelivery: new Date('2024-06-01T00:00:00Z'),
                    deliverables: [
                        { $class: 'org.accordproject.supplyagreement@0.2.0.OrderItem', partNumber: 'Widget A', quantity: 100 }
                    ],
                },
            };

            const request: IDeliveryRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.DeliveryRequest',
                $identifier: 'req-3',
                $timestamp: new Date(),
                products: [
                    {
                        $class: 'org.accordproject.supplyagreement@0.2.0.Product',
                        partNumber: 'P001',
                        name: 'Widget A',
                        quantity: 100,
                        unitPrice: {
                            $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                            doubleValue: 10.0,
                            currencyCode: 'USD',
                        },
                    }
                ],
            };

            const result = await logic.trigger(model, request, stateWithDelivery, hostTime(), 0);
            expect(result.result.$class).toBe('org.accordproject.supplyagreement@0.2.0.DeliveryResponse');
            expect(result.state.paymentObligation).toBeDefined();
            expect(result.state.paymentObligation.amount.doubleValue).toBe(1000);
            expect(result.state.deliveryObligation).toBeUndefined();
            expect(result.events).toHaveLength(1);
            expect(result.events[0].$class).toBe('org.accordproject.supplyagreement@0.2.0.PaymentObligationEvent');
        });

        it('should throw if no delivery obligation exists', async () => {
            const request: IDeliveryRequest = {
                $class: 'org.accordproject.supplyagreement@0.2.0.DeliveryRequest',
                $identifier: 'req-3',
                $timestamp: new Date(),
                products: [],
            };
            await expect(logic.trigger(model, request, initialState, hostTime(), 0))
                .rejects.toThrow('Cannot deliver without having submitted a purchase order');
        });
    });
});
