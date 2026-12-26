import { ITemplateModel, IPaymentRequest, IPayOut } from "./generated/org.accordproject.carrentaltr@0.2.0";

type CarRentalResponse = {
    result: IPayOut;
};

// @ts-ignore TemplateLogic is imported by the runtime
class CarRentalLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IPaymentRequest, _state: unknown, now: string): Promise<CarRentalResponse> {
        return {
            result: {
                $class: 'org.accordproject.carrentaltr@0.2.0.PayOut',
                $timestamp: now,
                amount: data.paymentClause.amount
            }
        };
    }
}

export default CarRentalLogic;
