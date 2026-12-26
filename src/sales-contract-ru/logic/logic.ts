import { IMyRequest, IMyResponse, ITemplateModel } from "./generated/org.accordproject.salescontractru@0.1.0";

type SalesContractRuResponse = {
    result: IMyResponse;
};

// @ts-ignore
class SalesContractRuLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IMyRequest, _state: unknown, now: string): Promise<SalesContractRuResponse> {
        return {
            result: {
                output: request.input,
                $timestamp: now,
                $class: 'org.accordproject.salescontractru@0.1.0.MyResponse'
            }
        };
    }
}

export default SalesContractRuLogic;
