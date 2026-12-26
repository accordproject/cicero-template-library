import { IEmptyRequest, IEmptyResponse, ITemplateModel } from "./generated/org.accordproject.emptycontract@0.1.0";

type EmptyContractResponse = {
    result: IEmptyResponse;
}

// @ts-ignore
class EmptyContractLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IEmptyRequest, _state: unknown, now: string): Promise<EmptyContractResponse> {
        return {
            result: {
                $timestamp: now,
                $class: 'org.accordproject.emptycontract@0.1.0.EmptyResponse'
            }
        };
    }
}

export default EmptyContractLogic;
