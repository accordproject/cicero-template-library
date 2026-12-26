import { IEmptyRequest, IEmptyResponse, ITemplateModel } from "./generated/org.accordproject.empty@0.1.0";

type EmptyResponse = {
    result: IEmptyResponse;
}

// @ts-ignore
class EmptyLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IEmptyRequest, _state: unknown, now: string): Promise<EmptyResponse> {
        return {
            result: {
                $timestamp: now,
                $class: 'org.accordproject.empty@0.1.0.EmptyResponse'
            }
        };
    }
}

export default EmptyLogic;
