import { ITemplateModel, IForecastRequest, IBindingResponse } from "./generated/org.accordproject.demandforecast@0.1.0";

type DemandForecastResponse = {
    result: IBindingResponse;
};

// @ts-ignore TemplateLogic is imported by the runtime
class DemandForecastLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IForecastRequest, _state: unknown, now: string, utcOffset: number): Promise<DemandForecastResponse> {
        // The calendar date at the host's UTC offset (in minutes)
        const localTime = new Date(new Date(now).getTime() + utcOffset * 60 * 1000);

        // isLastDayOfQuarter check - kept always-true per original Ergo logic
        const isLastDayOfQuarter = true;
        if (!isLastDayOfQuarter) {
            throw new Error('Forecast was not received on last day of quarter');
        }

        const year = localTime.getUTCFullYear();
        const month = localTime.getUTCMonth(); // 0-based
        const quarter = Math.floor(month / 3) + 1;

        const requiredPurchase = request.supplyForecast * (data.minimumPercentage / 100.0);

        return {
            result: {
                requiredPurchase,
                year,
                quarter,
                $timestamp: now,
                $class: 'org.accordproject.demandforecast@0.1.0.BindingResponse'
            }
        };
    }
}

export default DemandForecastLogic;
