import { IMyRequest, IMyResponse, ITemplateModel } from './generated/org.accordproject.onlinepaymentcontracttr@0.1.0';

type OnlinePaymentResponse = {
    result: IMyResponse;
};

// @ts-ignore TemplateLogic is injected by the runtime
class OnlinePaymentContractTRLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IMyRequest, _state: unknown, now: string): Promise<OnlinePaymentResponse> {
        return {
            result: {
                $class: 'org.accordproject.onlinepaymentcontracttr@0.1.0.MyResponse',
                $timestamp: now,
                output: request.input,
            },
        };
    }
}

export default OnlinePaymentContractTRLogic;
