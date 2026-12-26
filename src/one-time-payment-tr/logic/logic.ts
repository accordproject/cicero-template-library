import {
    ITemplateModel,
    IOneTimePaymentState,
    IPaymentReceived,
    IPaymentReceivedResponse,
    IPaymentObligationEvent,
} from './generated/org.accordproject.onetimepaymenttr@0.2.0';

interface OneTimePaymentEngineResponse extends EngineResponse<IOneTimePaymentState> {
    result: IPaymentReceivedResponse;
    state: IOneTimePaymentState;
    events: IPaymentObligationEvent[];
}

// @ts-ignore TemplateLogic is injected by the runtime
class OneTimePaymentLogic extends TemplateLogic<ITemplateModel, IOneTimePaymentState> {

    // @ts-ignore InitResponse is injected by the runtime
    async init(data: ITemplateModel, now: string): Promise<InitResponse<IOneTimePaymentState>> {
        const event: IPaymentObligationEvent = {
            $class: 'org.accordproject.onetimepaymenttr@0.2.0.PaymentObligationEvent',
            $timestamp: now,
            amount: data.totalPurchasePrice,
            description: `${data.buyer} should pay total purchase price to ${data.seller}`,
        };
        return {
            state: {
                $class: 'org.accordproject.onetimepaymenttr@0.2.0.OneTimePaymentState',
                $identifier: data.$identifier,
                status: 'INITIALIZED',
            },
            events: [event],
        };
    }

    // @ts-ignore now is passed by the runtime
    async trigger(
        data: ITemplateModel,
        request: IPaymentReceived,
        state: IOneTimePaymentState,
        now: string
    ): Promise<OneTimePaymentEngineResponse> {
        if (state.status !== 'INITIALIZED') {
            throw new Error('Payment has already been received.');
        }
        return {
            result: { $class: 'org.accordproject.onetimepaymenttr@0.2.0.PaymentReceivedResponse', $timestamp: now },
            state: { $class: 'org.accordproject.onetimepaymenttr@0.2.0.OneTimePaymentState', $identifier: state.$identifier, status: 'COMPLETED' },
            events: [],
        };
    }
}

export default OneTimePaymentLogic;
