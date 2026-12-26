import {
    ITemplateModel,
    IAgreementState,
    IForecastRequest,
    IForecastResponse,
    IPurchaseRequest,
    IPurchaseResponse,
    IDeliveryRequest,
    IDeliveryResponse,
    IProduct,
    IOrderItem,
    IPurchaseObligationData,
    IDeliveryObligationData,
    IPurchaseObligationEvent,
    IDeliveryObligationEvent,
    IPaymentObligationEvent,
} from './generated/org.accordproject.supplyagreement@0.2.0';

interface SupplyAgreementResponse extends EngineResponse<IAgreementState> {
    result: IForecastResponse | IPurchaseResponse | IDeliveryResponse;
    state: IAgreementState;
    events: (IPurchaseObligationEvent | IDeliveryObligationEvent | IPaymentObligationEvent)[];
}

// @ts-ignore TemplateLogic is injected by the runtime
class SupplyAgreementLogic extends TemplateLogic<ITemplateModel, IAgreementState> {

    // @ts-ignore InitResponse is injected by the runtime
    async init(data: ITemplateModel): Promise<InitResponse<IAgreementState>> {
        return {
            state: {
                $class: 'org.accordproject.supplyagreement@0.2.0.AgreementState',
                $identifier: data.$identifier,
                purchaseObligation: undefined,
                deliveryObligation: undefined,
                paymentObligation: undefined,
            }
        };
    }

    /**
     * Compute the total price of a set of products
     */
    private purchaseOrderPrice(products: IProduct[]): number {
        return products.reduce((sum, p) => sum + p.quantity * p.unitPrice.doubleValue, 0);
    }

    /**
     * Get the quarter (1-4) from a date shifted to the host's UTC offset
     */
    private getQuarter(date: Date): number {
        return Math.floor(date.getUTCMonth() / 3) + 1;
    }

    // @ts-ignore now is passed by the runtime
    async trigger(
        data: ITemplateModel,
        request: IForecastRequest | IPurchaseRequest | IDeliveryRequest,
        state: IAgreementState,
        now: string,
        utcOffset: number
    ): Promise<SupplyAgreementResponse> {
        const requestClass = request.$class;

        if (requestClass === 'org.accordproject.supplyagreement@0.2.0.ForecastRequest') {
            return this.demandForecast(data, request as IForecastRequest, state, now, utcOffset);
        } else if (requestClass === 'org.accordproject.supplyagreement@0.2.0.PurchaseRequest') {
            return this.purchase(data, request as IPurchaseRequest, state, now);
        } else if (requestClass === 'org.accordproject.supplyagreement@0.2.0.DeliveryRequest') {
            return this.delivery(data, request as IDeliveryRequest, state, now);
        } else {
            throw new Error(`Unknown request type: ${requestClass}`);
        }
    }

    private async demandForecast(
        data: ITemplateModel,
        request: IForecastRequest,
        state: IAgreementState,
        now: string,
        utcOffset: number
    ): Promise<SupplyAgreementResponse> {
        const currentTime = new Date(now);

        if (new Date(data.effectiveDate) >= currentTime) {
            throw new Error('Forecast was received before the effective date');
        }

        const requiredPurchase = request.supplyForecast * (data.minimumPercentage / 100.0);
        // The calendar date at the host's UTC offset (in minutes)
        const localTime = new Date(currentTime.getTime() + utcOffset * 60 * 1000);
        const year = localTime.getUTCFullYear();
        const quarter = this.getQuarter(localTime);

        const purchaseObligation: IPurchaseObligationData = {
            $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseObligationData',
            party: data.buyer,
            requiredPurchase,
            year,
            quarter,
        };

        const newState: IAgreementState = {
            $class: 'org.accordproject.supplyagreement@0.2.0.AgreementState',
            $identifier: state.$identifier,
            purchaseObligation,
            deliveryObligation: undefined,
            paymentObligation: undefined,
        };

        const event: IPurchaseObligationEvent = {
            $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseObligationEvent',
            $timestamp: now,
            party: data.buyer,
            requiredPurchase,
            year,
            quarter,
        };

        return {
            result: {
                $class: 'org.accordproject.supplyagreement@0.2.0.ForecastResponse',
                $timestamp: now,
            },
            state: newState,
            events: [event],
        };
    }

    private async purchase(
        data: ITemplateModel,
        request: IPurchaseRequest,
        state: IAgreementState,
        now: string
    ): Promise<SupplyAgreementResponse> {
        if (!state.purchaseObligation) {
            throw new Error('Cannot purchase without having submitted a demand forecast');
        }

        const orderItems: IOrderItem[] = request.purchaseOrder.products.map(p => ({
            $class: 'org.accordproject.supplyagreement@0.2.0.OrderItem',
            partNumber: p.name,
            quantity: p.quantity,
        }));

        const deliveryObligation: IDeliveryObligationData = {
            $class: 'org.accordproject.supplyagreement@0.2.0.DeliveryObligationData',
            party: data.supplier,
            expectedDelivery: request.purchaseOrder.deliveryDate,
            deliverables: orderItems,
        };

        const newState: IAgreementState = {
            $class: 'org.accordproject.supplyagreement@0.2.0.AgreementState',
            $identifier: state.$identifier,
            purchaseObligation: undefined,
            deliveryObligation,
            paymentObligation: undefined,
        };

        const event: IDeliveryObligationEvent = {
            $class: 'org.accordproject.supplyagreement@0.2.0.DeliveryObligationEvent',
            $timestamp: now,
            party: data.supplier,
            expectedDelivery: request.purchaseOrder.deliveryDate,
            deliverables: orderItems,
        };

        return {
            result: {
                $class: 'org.accordproject.supplyagreement@0.2.0.PurchaseResponse',
                $timestamp: now,
            },
            state: newState,
            events: [event],
        };
    }

    private async delivery(
        data: ITemplateModel,
        request: IDeliveryRequest,
        state: IAgreementState,
        now: string
    ): Promise<SupplyAgreementResponse> {
        if (!state.deliveryObligation) {
            throw new Error('Cannot deliver without having submitted a purchase order');
        }

        const amountValue = this.purchaseOrderPrice(request.products);
        const currencyCode = request.products[0].unitPrice.currencyCode;

        const amount = {
            $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
            doubleValue: amountValue,
            currencyCode,
        };

        const paymentObligation = {
            $class: 'org.accordproject.supplyagreement@0.2.0.PaymentObligationData',
            party: data.buyer,
            amount,
        };

        const newState: IAgreementState = {
            $class: 'org.accordproject.supplyagreement@0.2.0.AgreementState',
            $identifier: state.$identifier,
            purchaseObligation: undefined,
            deliveryObligation: undefined,
            paymentObligation,
        };

        const event: IPaymentObligationEvent = {
            $class: 'org.accordproject.supplyagreement@0.2.0.PaymentObligationEvent',
            $timestamp: now,
            party: data.buyer,
            amount,
        };

        return {
            result: {
                $class: 'org.accordproject.supplyagreement@0.2.0.DeliveryResponse',
                $timestamp: now,
            },
            state: newState,
            events: [event],
        };
    }
}

export default SupplyAgreementLogic;
